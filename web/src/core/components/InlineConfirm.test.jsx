import React, {useRef, useState} from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import InlineConfirm from './InlineConfirm';

function Harness({onConfirm = () => {}, error = null, busy = false}) {
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button ref={trigger} type="button" onClick={() => setOpen(true)}>Supprimer</button>
      {open && (
        <InlineConfirm message="Supprimer Marcus ?" help="Rien ne revient." confirmLabel="Supprimer définitivement"
          onConfirm={onConfirm} onCancel={() => setOpen(false)} returnFocusRef={trigger} error={error} busy={busy} />
      )}
    </div>
  );
}

describe('InlineConfirm', () => {
  it('ouvre une alerte nommée, focus sur « Annuler »', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer'}));
    const dialog = screen.getByRole('alertdialog', {name: 'Supprimer Marcus ?'});
    expect(dialog).toHaveAccessibleDescription('Rien ne revient.');
    expect(screen.getByRole('button', {name: 'Annuler'})).toHaveFocus();
  });

  it('Échap ferme et rend le focus au déclencheur', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer'}));
    fireEvent.keyDown(screen.getByRole('alertdialog'), {key: 'Escape'});
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', {name: 'Supprimer'})).toHaveFocus();
  });

  it('« Annuler » ferme aussi et rend le focus', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer'}));
    fireEvent.click(screen.getByRole('button', {name: 'Annuler'}));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', {name: 'Supprimer'})).toHaveFocus();
  });

  it('confirme, et affiche une erreur sur place', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} error="Le lien n'a pas pu être effacé." />);
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer'}));
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer définitivement'}));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent("Le lien n'a pas pu être effacé.");
  });

  it('pendant l’envoi, les boutons sont indisponibles sans attribut disabled', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} busy />);
    fireEvent.click(screen.getByRole('button', {name: 'Supprimer'}));
    const go = screen.getByRole('button', {name: 'Supprimer définitivement'});
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(go).not.toBeDisabled();
    fireEvent.click(go);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
