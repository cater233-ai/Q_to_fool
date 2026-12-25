pub(crate) use super::model::{Bank, Catalog, Question, SEED};
use super::Store;
use rusqlite::{params, Transaction};

pub(super) fn initialize(tx: &Transaction<'_>) -> rusqlite::Result<()> {
    let exists: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='questions')",
        [],
        |row| row.get(0),
    )?;
    if exists && tx.column_exists(None, "questions", "tags")? {
        return Ok(());
    }
    let seed: Catalog = serde_json::from_str(SEED)
        .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
    if exists {
        // 旧题目用主题初始化标签，只有题号和题干都一致的示例题才补充预设标签。
        tx.execute_batch(
            "ALTER TABLE questions ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'
             CHECK (json_valid(tags) AND json_type(tags) = 'array');
             UPDATE questions SET tags=json_array(topic) WHERE trim(topic)<>'';",
        )?;
        for q in seed.questions {
            tx.execute(
                "UPDATE questions SET tags=?1 WHERE id=?2 AND text=?3",
                params![encode_list(&q.tags)?, q.id, q.text],
            )?;
        }
        return Ok(());
    }
    tx.execute_batch(include_str!("catalog.sql"))?;
    for q in seed.questions {
        tx.execute(
            "INSERT INTO questions(id,topic,text,options,answer,explanation,tags) VALUES(?1,?2,?3,?4,?5,?6,?7)",
            params![q.id, q.topic, q.text, encode_list(&q.options)?, q.answer, q.why, encode_list(&q.tags)?],
        )?;
    }
    for bank in seed.banks {
        tx.execute(
            "INSERT INTO question_banks(id,name,description) VALUES(?1,?2,?3)",
            params![bank.id, bank.name, bank.description],
        )?;
        insert_links(tx, tx.last_insert_rowid(), &bank.question_ids)?;
    }
    Ok(())
}

fn encode_list(items: &[String]) -> rusqlite::Result<String> {
    serde_json::to_string(items).map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))
}

fn read_list(row: &rusqlite::Row<'_>, index: usize) -> rusqlite::Result<Vec<String>> {
    let value: String = row.get(index)?;
    serde_json::from_str(&value).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(index, rusqlite::types::Type::Text, Box::new(e))
    })
}

fn insert_links(tx: &Transaction<'_>, bank: i64, ids: &[i64]) -> rusqlite::Result<()> {
    let mut insert =
        tx.prepare("INSERT INTO bank_questions(bank_id,question_id,position) VALUES(?1,?2,?3)")?;
    for (position, id) in ids.iter().enumerate() {
        insert.execute((bank, id, position))?;
    }
    Ok(())
}

impl Store {
    pub(crate) fn catalog(&self) -> Result<Catalog, String> {
        let db = self.0.lock().map_err(|_| "存储不可用")?;
        let mut query = db
            .prepare(
                "SELECT id,topic,text,options,answer,explanation,tags FROM questions ORDER BY id",
            )
            .map_err(|_| "读取题目失败")?;
        let questions = query
            .query_map([], |row| {
                Ok(Question {
                    id: row.get(0)?,
                    topic: row.get(1)?,
                    text: row.get(2)?,
                    options: read_list(row, 3)?,
                    tags: read_list(row, 6)?,
                    answer: row.get(4)?,
                    why: row.get(5)?,
                })
            })
            .and_then(|rows| rows.collect::<rusqlite::Result<Vec<_>>>())
            .map_err(|_| "读取题目失败")?;

        // 一次有序查询读取所有关联，空题库也会返回。
        let mut query = db
            .prepare(
                "SELECT b.id,b.name,b.description,l.question_id FROM question_banks b
             LEFT JOIN bank_questions l ON l.bank_id=b.id ORDER BY b.id,l.position",
            )
            .map_err(|_| "读取题库失败")?;
        let mut banks: Vec<Bank> = Vec::new();
        let mut rows = query.query([]).map_err(|_| "读取题库失败")?;
        while let Some(row) = rows.next().map_err(|_| "读取题库失败")? {
            let id: i64 = row.get(0).map_err(|_| "题库编号无效")?;
            if banks.last().is_none_or(|b| b.id != Some(id)) {
                banks.push(Bank {
                    id: Some(id),
                    name: row.get(1).map_err(|_| "题库名称无效")?,
                    description: row.get(2).map_err(|_| "题库介绍无效")?,
                    question_ids: vec![],
                });
            }
            let qid = row.get::<_, Option<i64>>(3).map_err(|_| "题号无效")?;
            if let (Some(bank), Some(qid)) = (banks.last_mut(), qid) {
                bank.question_ids.push(qid);
            }
        }
        Ok(Catalog { questions, banks })
    }

    pub(crate) fn save_question_tags(&self, id: i64, tags: Vec<String>) -> Result<(), String> {
        let mut unique = Vec::new();
        for tag in tags {
            let tag = tag.trim().to_owned();
            if !tag.is_empty() && !unique.contains(&tag) {
                unique.push(tag);
            }
        }
        let db = self.0.lock().map_err(|_| "存储不可用")?;
        let data = encode_list(&unique).map_err(|_| "标签格式错误")?;
        let changed = db
            .execute("UPDATE questions SET tags=?1 WHERE id=?2", (data, id))
            .map_err(|_| "标签保存失败")?;
        if changed == 0 {
            return Err("题目不存在".into());
        }
        Ok(())
    }

    pub(crate) fn save_bank(&self, mut bank: Bank) -> Result<Bank, String> {
        bank.name = bank.name.trim().to_owned();
        bank.description = bank.description.trim().to_owned();
        if bank.name.is_empty()
            || bank.name.chars().count() > 60
            || bank.description.chars().count() > 500
        {
            return Err("请填写题库名称，名称限 60 字，介绍限 500 字。".into());
        }
        let mut db = self.0.lock().map_err(|_| "存储不可用")?;
        let tx = db.transaction().map_err(|_| "无法开始保存题库")?;
        let id = if let Some(id) = bank.id {
            let changed = tx
                .execute(
                    "UPDATE question_banks SET name=?1,description=?2 WHERE id=?3",
                    params![bank.name, bank.description, id],
                )
                .map_err(|_| "更新题库失败")?;
            if changed == 0 {
                return Err("题库不存在".into());
            }
            tx.execute("DELETE FROM bank_questions WHERE bank_id=?1", [id])
                .map_err(|_| "更新题库失败")?;
            id
        } else {
            tx.execute(
                "INSERT INTO question_banks(name,description) VALUES(?1,?2)",
                params![bank.name, bank.description],
            )
            .map_err(|_| "新建题库失败")?;
            tx.last_insert_rowid()
        };
        insert_links(&tx, id, &bank.question_ids)
            .map_err(|_| "保存失败，请检查是否有重复或不存在的题号。")?;
        tx.commit().map_err(|_| "题库保存失败")?;
        bank.id = Some(id);
        Ok(bank)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn bank(id: Option<i64>, ids: Vec<i64>) -> Bank {
        Bank {
            id,
            name: "测试题库".into(),
            description: "共享题目".into(),
            question_ids: ids,
        }
    }

    #[test]
    fn upgrade_preserves_existing_questions_and_custom_tags() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        {
            let mut conn = db.0.lock().unwrap();
            let tx = conn.transaction().unwrap();
            tx.execute_batch(
                "ALTER TABLE questions DROP COLUMN tags;
                UPDATE questions SET text='旧题干', topic='旧主题' WHERE id=1;",
            )
            .unwrap();
            initialize(&tx).unwrap();
            tx.commit().unwrap();
        }
        let migrated = db.catalog().unwrap();
        assert_eq!(migrated.questions[0].tags, ["旧主题"]);
        assert_eq!(migrated.questions[1].tags, ["栈", "后进先出"]);
        db.save_question_tags(1, vec![" 实战 ".into(), "实战".into(), "".into()])
            .unwrap();
        assert!(db.save_question_tags(999999, vec![]).is_err());
        {
            let mut conn = db.0.lock().unwrap();
            let tx = conn.transaction().unwrap();
            initialize(&tx).unwrap();
            tx.commit().unwrap();
        }
        let saved = db.catalog().unwrap();
        assert_eq!(saved.questions[0].tags, ["实战"]);
        assert_eq!(saved.questions[0].text, "旧题干");
        assert_eq!(
            saved
                .banks
                .iter()
                .filter(|b| b.question_ids.contains(&1))
                .count(),
            2
        );
        db.save_question_tags(1, vec![]).unwrap();
        assert!(db.catalog().unwrap().questions[0].tags.is_empty());
    }

    #[test]
    fn sharing_and_removing_references_preserves_questions_and_other_banks() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let original = db.catalog().unwrap();
        let a = db.save_bank(bank(None, vec![3, 1])).unwrap();
        let b = db.save_bank(bank(None, vec![1])).unwrap();
        assert_ne!(a.id, b.id);
        db.save_bank(bank(b.id, vec![])).unwrap();
        let catalog = db.catalog().unwrap();
        assert_eq!(catalog.questions.len(), original.questions.len());
        assert_eq!(catalog.questions.iter().filter(|q| q.id == 1).count(), 1);
        let find = |id| catalog.banks.iter().find(|entry| entry.id == id).unwrap();
        assert_eq!(find(a.id).question_ids, [3, 1]);
        assert!(find(b.id).question_ids.is_empty());
    }

    #[test]
    fn invalid_reference_rolls_back_entire_bank_edit() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let original = db.save_bank(bank(None, vec![2])).unwrap();
        for ids in [vec![1, 1], vec![1, 999999]] {
            let mut invalid = bank(original.id, ids);
            invalid.name = "不应写入".into();
            assert!(db.save_bank(invalid).is_err());
            let catalog = db.catalog().unwrap();
            let saved = catalog.banks.iter().find(|b| b.id == original.id).unwrap();
            assert_eq!(saved.name, original.name);
            assert_eq!(saved.question_ids, original.question_ids);
        }
    }
}
