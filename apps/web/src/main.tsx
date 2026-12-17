import '@fontsource-variable/pixelify-sans';
import '@fontsource-variable/hanken-grotesk';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import { createStore } from './app/store';
import { loadProgress, saveProgressOnChange } from './features/checkout/progress';

// Reading `localStorage` throws when the browser blocks site storage; the checkout then just
// doesn't survive a refresh.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();
const store = createStore(storage && loadProgress(storage, Date.now()));
if (storage) saveProgressOnChange(store, storage);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
