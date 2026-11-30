import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { App } from './App.js';

describe('App', () => {
  it('renders the wordmark and tagline', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /planchette/i })).toBeInTheDocument();
    expect(screen.getByText(/spirit boards were for hearing the dead/i)).toBeInTheDocument();
  });
});
