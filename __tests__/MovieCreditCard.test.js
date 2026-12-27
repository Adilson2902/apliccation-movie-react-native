import * as React from 'react';
import {act, create} from 'react-test-renderer';
import MyFavMovies from '../src/components/filmesfav';
import MyFavActors from '../src/components/actors';

jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Image: 'Image',
  StyleSheet: {create: rules => rules},
}));

let tree;
afterEach(() => {
  if (tree) act(() => { tree.unmount(); });
  tree = undefined;
});

test('preserva o pôster salvo e agrupa o título para o leitor de tela', () => {
  const uri = 'https://image.tmdb.org/t/p/w500/filme.jpg';
  act(() => { tree = create(<MyFavMovies profile_path={uri} title="Mar" />); });
  expect(tree.root.findByType('Image').props.source.uri).toBe(uri);
  expect(tree.root.findByProps({accessible: true}).props.accessibilityLabel)
    .toBe('Mar. Filme favorito');
});

test('não requisita pôster inválido de favoritos antigos', () => {
  const uri = 'https://image.tmdb.org/t/p/w500null';
  act(() => { tree = create(<MyFavMovies profile_path={uri} />); });
  expect(tree.root.findAllByType('Image')).toHaveLength(0);
  expect(tree.root.findByProps({children: 'Sem pôster'})).toBeTruthy();
});

test('mostra o papel com a foto do elenco e se recupera de falhas', () => {
  const cast = path => (
    <MyFavActors original_name="Ana" character="Luz" profile_path={path} />
  );
  act(() => { tree = create(cast('/ana.jpg')); });
  expect(tree.root.findByType('Image').props.source.uri)
    .toBe('https://image.tmdb.org/t/p/w500/ana.jpg');
  expect(tree.root.findByProps({accessible: true}).props.accessibilityLabel)
    .toBe('Ana. Personagem: Luz');
  act(() => { tree.root.findByType('Image').props.onError(); });
  expect(tree.root.findByProps({children: 'Sem foto'})).toBeTruthy();
  act(() => { tree.update(cast('/outra.jpg')); });
  expect(tree.root.findByType('Image').props.source.uri).toMatch(/outra\.jpg$/);
});
