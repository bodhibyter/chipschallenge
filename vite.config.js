import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths let the same build work at a domain root or under a
  // GitHub Pages project subpath such as /chipschallenge/.
  base: './',
});
