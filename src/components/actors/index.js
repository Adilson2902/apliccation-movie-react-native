import * as React from 'react';
import MovieCreditCard from '../MovieCreditCard';

export default function MyFavActors({original_name, character, profile_path}) {
  const name = typeof original_name === 'string' ? original_name.trim() : '';
  const role = typeof character === 'string' ? character.trim() : '';
  return (
    <MovieCreditCard
      image={profile_path}
      title={name || 'Nome não informado'}
      subtitle={role ? 'Personagem: ' + role : 'Personagem não informado'}
      placeholder="Sem foto"
    />
  );
}
