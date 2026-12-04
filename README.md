# Mad Hatter Volleyball

A one-page site for running a Mad Hatter volleyball tournament. People sign up in pairs, every round shuffles pairs into teams of two pairs, and the standings track each pair.

Live: https://alexfrey317.github.io/madhatter-volleyball/

- Random rounds, then Swiss rounds seeded by the standings. The number of pairs (8 to 40) and of each kind of round is set on the Setup tab.
- Then an upper and a lower bracket with fixed teams, built from each half of the standings.
- A court panel shows which courts are in use and by whom.
- Everything is saved in your own browser. Nobody else sees or changes your tournament. Export a backup from Setup.

Run it locally: open `index.html`, or `python3 -m http.server` in this folder.

Check the ranking, pairing and bracket logic: `node rank-test.js index.html`
