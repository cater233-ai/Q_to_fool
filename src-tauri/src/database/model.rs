use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const SEED: &str = include_str!("../../../src/features/study/catalog.json");

#[derive(Serialize, Deserialize, Clone)]
pub struct Question {
    pub id: i64,
    pub topic: String,
    pub tags: Vec<String>,
    pub text: String,
    pub options: Vec<String>,
    pub answer: usize,
    pub why: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Bank {
    pub id: Option<i64>,
    pub name: String,
    pub description: String,
    pub question_ids: Vec<i64>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Catalog {
    pub questions: Vec<Question>,
    pub banks: Vec<Bank>,
}

impl Catalog {
    pub fn valid(&self) -> bool {
        let mut ids = HashSet::new();
        let mut banks = HashSet::new();
        !self.questions.is_empty()
            && self.questions.iter().all(|q| {
                (1..=9_007_199_254_740_991).contains(&q.id)
                    && ids.insert(q.id)
                    && q.answer < q.options.len()
            })
            && self.banks.iter().all(|b| {
                let mut used = HashSet::new();
                b.id.is_some_and(|id| (1..=9_007_199_254_740_991).contains(&id) && banks.insert(id))
                    && !b.name.trim().is_empty()
                    && b.name.chars().count() <= 60
                    && b.description.chars().count() <= 500
                    && b.question_ids
                        .iter()
                        .all(|id| ids.contains(id) && used.insert(*id))
            })
    }
}

#[derive(Serialize, Deserialize, Default, Clone, PartialEq)]
pub struct Progress {
    pub favorites: Vec<i64>,
    pub review: Vec<i64>,
    pub attempts: Vec<Attempt>,
}

#[derive(Serialize, Deserialize, Clone, PartialEq)]
pub struct Attempt {
    id: i64,
    time: i64,
    choice: i64,
}

#[derive(Serialize, Deserialize)]
pub struct Document {
    pub revision: i64,
    pub body: String,
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn remote_catalog_rejects_duplicate_or_missing_references() {
        let mut c: Catalog = serde_json::from_str(SEED).unwrap();
        assert!(c.valid());
        c.banks[0].question_ids.push(1);
        assert!(!c.valid());
        c.banks[0].question_ids = vec![999999];
        assert!(!c.valid());
    }
    #[test]
    fn remote_progress_excludes_private_workspace_fields() {
        let value = serde_json::json!({"page":"home","favorites":[1],"review":[2],"attempts":[{"id":1,"time":3,"choice":2}],"query":"local","sessions":["local"]});
        let progress: Progress = serde_json::from_value(value).unwrap();
        let saved = serde_json::to_value(progress).unwrap();
        assert_eq!(saved.as_object().unwrap().len(), 3);
        assert_eq!(saved["favorites"][0], 1);
        assert_eq!(saved["review"][0], 2);
        assert_eq!(saved["attempts"][0]["choice"], 2);
    }
}
