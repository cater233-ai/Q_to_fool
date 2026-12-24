import { registerAppCommands } from './app/commands'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { flush, initialize } from './app/persistence'
import { desktop } from './services/desktop'
import './styles/base.css'
import './styles/layout.css'
import './styles/dialogs.css'
import './styles/agent.css'

async function boot() {
  registerAppCommands()
  await initialize()
  await desktop?.onCloseRequested(async (event) => {
    event.preventDefault()
    await flush()
    await desktop?.destroy()
  })
  createRoot(document.getElementById('root')!).render(<App />)
}
void boot()
