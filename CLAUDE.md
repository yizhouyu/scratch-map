# Notes for agents

Test downloads go to a temp dir; never ~/Downloads. (Browser checks launch Chrome with `downloadsPath` under `/tmp`; `tests/make.test.mjs` asserts it.)
