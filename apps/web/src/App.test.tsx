import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import App from './App';
import { createStore } from './app/store';

test('renders the header and the product page', async () => {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('[]', { headers: { 'Content-Type': 'application/json' } }));

  render(
    <Provider store={createStore()}>
      <App />
    </Provider>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Yuno' })).toBeInTheDocument();
  expect(await screen.findByText(/The workshop is empty right now/)).toBeInTheDocument();
  fetchMock.mockRestore();
});
