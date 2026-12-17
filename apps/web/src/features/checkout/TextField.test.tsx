import { render, screen } from '@testing-library/react';
import { SelectField, TextField } from './TextField';

const noop = () => {};

it('keeps its own id and description next to the error message', () => {
  render(
    <>
      <p id="hint">As on your card.</p>
      <TextField
        label="Name"
        id="holder"
        aria-describedby="hint"
        error="Enter the name."
        value=""
        onChange={noop}
      />
    </>,
  );

  const input = screen.getByLabelText('Name');
  expect(input).toHaveAttribute('id', 'holder');
  expect(input).toHaveAccessibleDescription('As on your card. Enter the name.');
});

it('does the same for a select', () => {
  render(
    <>
      <p id="where">Where it ships.</p>
      <SelectField
        label="Department"
        aria-describedby="where"
        error="Choose a department."
        placeholder="Choose one"
        options={['Antioquia']}
        value=""
        onChange={noop}
      />
    </>,
  );

  expect(screen.getByLabelText('Department')).toHaveAccessibleDescription(
    'Where it ships. Choose a department.',
  );
});
