import './ui/styles.css';
import { openStore } from './data/store';
import { createApp } from './ui/app';
import { createHome } from './ui/home';
import { openLog } from './ui/log';

const root = document.querySelector<HTMLElement>('#app')!;

async function start() {
  const app = await createApp(await openStore(), (app, day, exerciseId) => openLog(app, root, day, exerciseId));
  root.replaceChildren(createHome(app, root));
}

start().catch((error) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'broken';
  message.textContent = "Muscle log can't open its saved workouts on this phone. Close the app and open it again. If you're in a private window, use a normal one.";
  root.replaceChildren(message);
});
