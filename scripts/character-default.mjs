// The canonical Oogatron file is also the boundary for the shared default mesh.
export const characterSource = (row) => `// Default Ooga from Oogatron; customize this file to give it a look or voice.
(() => {
  "use strict";
  const BL = window.BL;
  BL.characters.add({
    handle: ${JSON.stringify(row.handle)},
    joined: ${row.joined},
    lastCommit: ${row.lastCommit}
  });
})();
`;

// Read just the dates needed to reproduce the file. Compare the entire source.
export const generatedRow = (source, handle) => {
  const dates = /\n    joined: (\d+),\n    lastCommit: (\d+)\n/.exec(source);
  if (!dates) return null;
  const row = { handle, joined: Number(dates[1]), lastCommit: Number(dates[2]) };
  return source === characterSource(row) ? row : null;
};
export const generatedDefault = (source, handle) => !!generatedRow(source, handle);
