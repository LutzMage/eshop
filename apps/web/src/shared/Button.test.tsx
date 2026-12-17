import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button';

describe('Button', () => {
  it('is a primary, non-submitting button by default', () => {
    render(<Button>Pay with credit card</Button>);
    const button = screen.getByRole('button', { name: 'Pay with credit card' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('button', 'primary');
  });

  it('takes the secondary style, extra classes and a click handler', () => {
    const onClick = jest.fn();
    render(
      <Button variant="secondary" className="wide" onClick={onClick}>
        Try again
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Try again' });
    expect(button).toHaveClass('button', 'secondary', 'wide');
    expect(button).not.toHaveClass('primary');

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
