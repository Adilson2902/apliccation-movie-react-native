import * as React from 'react';
import MovieCreditCard from '../MovieCreditCard';

export default function MyFavMovies({title, profile_path}) {
  const name = typeof title === 'string' ? title.trim() : '';
  return (
    <MovieCreditCard
      image={profile_path}
      title={name || 'Filme sem título'}
      subtitle="Filme favorito"
      placeholder="Sem pôster"
    />
  );
}
