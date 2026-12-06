# Productivity 2.0

A calendar for keeping track of class assignments. Add your courses, click a day to add an assignment, and check things off as you go. It works on computers and phones.

- **Just want to use it?** Go to [productivity989.vercel.app](https://productivity989.vercel.app) and follow [Using the app](#using-the-app).
- **Want to run your own copy?** Skip to [Setting up your own copy](#setting-up-your-own-copy).

## Using the app

### First steps

1. **Create an account.** Click "new here? create an account", then pick a username (at least 3 characters) and a password (at least 8). There is no password reset, so save your password somewhere. Each account only sees its own courses and assignments.
2. **Add your courses.** Open the ⋮ menu by the course list (right side on a computer, bottom on a phone) and choose **add course**. Click the colored dot to change its color.
3. **Add an assignment.** Click an empty spot on the day it's due and type a title. It saves automatically.

### Everyday use

| To do this | Do this |
| --- | --- |
| See an assignment's details | Click it |
| Edit an assignment | Click it, then **edit** |
| Add a checklist to an assignment | Click it, then **+** next to "tasks" |
| Change its status, star it, or delete it | Right-click it |
| Move it to another day | Drag it there (Ctrl+Z or Cmd+Z undoes the move) |
| Jump to a date | Click the month name |
| Change months on a phone | Swipe left or right |

Clicking a task's checkbox cycles through partly done, done, and not done.

### Reading the calendar

- **Color** shows the course.
- **Border** shows the length: dotted is short, dashed is medium, solid is long.
- **Fill** shows the status: it fades as you go from not started to just started to almost done. Finished assignments are dimmed.

### Starting a new semester

Choose **clear courses** in the ⋮ menu to start with an empty calendar. Nothing is deleted: **view all courses** lists every course from every semester, and checking one puts it back on the calendar with its assignments.

## Setting up your own copy

You'll need:

- [Node.js](https://nodejs.org) 22.12 or newer
- [Git](https://git-scm.com)
- Accounts on [GitHub](https://github.com), [Neon](https://neon.tech) (the database), and [Vercel](https://vercel.com) (the hosting)

### 1. Put it online

1. Fork this repo on GitHub.
2. In Neon, create a project and copy its connection string. It starts with `postgresql://`.
3. In Vercel, import your fork as a new project. Before deploying, add an environment variable named `DATABASE_URL` with the connection string as its value. Make sure it's enabled for Development as well as Production if you plan to run the app locally.
4. Deploy, open the site, and create an account. The database tables are created automatically.

Anyone who can open your site can create an account on it.

### 2. Run it on your computer (optional)

Replace `<your-username>` with your GitHub username:

```sh
git clone https://github.com/<your-username>/productivity989.git
cd productivity989
npm install
npx vercel link
npx vercel env pull .env.local
npx vercel dev
```

`vercel link` asks which Vercel project to use; pick the one you just made. Then open the address `vercel dev` prints, usually http://localhost:3000.

Use `npx vercel dev` rather than `npm run dev`, which starts only the front end, so signing in won't work.

Your local copy uses whatever database `DATABASE_URL` points to. If that's the same one as your live site, changes you make locally show up there too.

Never commit `.env.local`, since it contains your database password. Git already ignores it.

### Troubleshooting

- **"server misconfigured: DATABASE_URL"**: the variable is missing or isn't a Postgres connection string. Fix it in Vercel, then redeploy. Locally, run `npx vercel env pull .env.local` again and restart.
- **"server error"**: check the function logs in Vercel, or the terminal if you're running locally.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/` | The front end (React, Vite, Tailwind). `Calendar.jsx` is the main screen. |
| `api/` | The back end (Vercel functions). The database tables are defined in `api/_lib/server.js`. |
| `public/` | Images, such as the site icon |
| `scripts/` | One-time tools for moving data from version 1. New setups don't need them, and `migrate` can delete data, so don't run them on a new database. |
