import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the shop name', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Hexcraft' })).toBeInTheDocument();
});
