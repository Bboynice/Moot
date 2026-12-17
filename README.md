# Moot

Moot is a structured debate forum built with Flask, SQLite, vanilla ES6 JavaScript, and SASS. Instead of burying points in a flat chronological feed, it separates discussions into topics, linked claims, categorized top-level responses, and nested reply threads.

## How it works

- **Topics & search**: Browse recently active topics, search by keyword, and paginate through older discussions.
- **Linked claims**: Inside each topic, claims can be marked as **Opposed** or **Equivalent** to other claims in the same topic so readers can see where positions clash or overlap.
- **Three-column claim view**: Direct replies to a claim are grouped into **Supporting Arguments**, **Clarifications**, and **Counterarguments**.
- **Nested thread explorer**: Clicking any reply opens the full thread modal where participants can add nested **Evidence**, **Support**, or **Rebuttal** replies.
- **Themes & accounts**: Includes a persistent dark/light theme switcher, session-based login and registration (with a one-click test user autofill on the login dialog), and a user profile activity feed.

## Screenshots

### Browse topics
![Browse topics page](docs/screenshots/topics-desktop.png)

### Topic claims and relationships
![Topic page with Opposed and Equivalent linked claims](docs/screenshots/topic-claims.png)

### Claim view (light theme)
![Three-column claim view in light theme](docs/screenshots/claim-columns-light.png)

### Nested thread view and reply input
![Nested reply thread modal with open inline composer](docs/screenshots/thread-nested-composer.png)

### Mobile responsive layout
<img src="docs/screenshots/topics-mobile.png" alt="Mobile responsive topic page" width="320">

## Project structure

```text
moot/
├── app.py              # Flask routes, SQLite queries, and JSON APIs
├── init_db.py          # Initializes db.sqlite from schema.sql
├── schema.sql          # SQLite schema and relationship lookup tables
├── requirements.txt    # Python dependencies
├── package.json        # Dart Sass build/watch scripts
├── static/
│   ├── assets/         # Topic banner image and SVG icon sprite
│   ├── css/main.css    # Compiled stylesheet
│   ├── js/             # ES6 modules (auth, modals, pagination, search, theme, toasts)
│   └── sass/           # SASS partials and variables
└── templates/
    ├── base.html
    ├── components/     # Auth, topic, claim, thread modals and toast popups
    └── pages/          # Index, topic, claim, profile, about, and 404 views
```

## Local setup

1. **Install Python dependencies**

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Initialize the SQLite database**

   ```bash
   python3 init_db.py
   ```

   > Warning: running `init_db.py` executes `schema.sql`, which drops and recreates all tables in `db.sqlite`.

3. **Compile SASS (optional unless editing styles)**

   ```bash
   npm install
   npm run sass:build
   ```

   For live CSS recompilation during development:

   ```bash
   npm run sass:watch
   ```

4. **Run the development server**

   ```bash
   export SECRET_KEY="your-local-secret"
   flask --app app run --debug
   ```

   Then open `http://127.0.0.1:5000` in your browser. If you have test data loaded, click **Login/Register** and use **Autofill Test User** to try posting claims and replies right away.
