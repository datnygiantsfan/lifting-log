# Lifting Log

A workout log that installs to an iPhone Home Screen from Safari and works offline. No build step and no server: GitHub Pages serves these files as they are.

- `plan.js`: the starting six-day plan
- `muscles.js`: which muscles each exercise works
- `bodymap.js`: the tappable body on the My plan tab
- `body.js`: the body drawing. Muscle map: Humanome (humanome.co), from Z-Anatomy and BodyParts3D, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `store.js`: saved data, history and backups
- `app.js`: screens and buttons
- `timer.js`: rest chime and keeping the screen on
- `sw.js`: offline copy. Change `VERSION` in it with every release.

Logged workouts stay on the phone and are never uploaded.

To run it on a computer: `python3 -m http.server`, then open http://localhost:8000.
