import { render, screen } from '@testing-library/react';
import { Header } from './Header';

describe('Header', () => {
  it('shows the shop name as the page heading, with the tagline', () => {
    render(<Header />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Hexcraft' })).toBeInTheDocument();
    expect(screen.getByText('Handmade, lightly enchanted')).toBeInTheDocument();
  });
});
