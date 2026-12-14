/**
 * Walkthroughs: short captioned videos of the staff app, shown on /walkthroughs/.
 *
 * Each entry points at an MP4 and a poster image in public/videos/. The steps list repeats the
 * on-screen captions as text, so the page works without sound or video and search engines can
 * read it. Videos are recorded from the sample data (or an empty database for first-use setup) with Playwright and ffmpeg; the recording
 * script lives in the project files (videos/source), not in this package.
 */

/** One walkthrough video and its text version. */
export interface Walkthrough {
  /** Anchor on the page, for example "user-fields". */
  id: string;
  title: string;
  /** One plain sentence on what the video shows. */
  summary: string;
  /** Path under public/, for example "/videos/user-fields.mp4". */
  video: string;
  poster: string;
  /** Length shown beside the title, for example "1:20". */
  duration: string;
  /** Link to the matching section of the Features page, if there is one. */
  feature?: string;
  /** What happens in the video, in order (the on-screen captions as text). */
  steps: string[];
}

/** Newest first. */
export const walkthroughs: Walkthrough[] = [
  {
    id: "first-use-setup",
    title: "First-use setup",
    summary: "Set up a fresh install, sign in for the first time, and get your branding, defaults, locations and staff ready.",
    video: "/videos/first-use-setup.mp4",
    poster: "/videos/first-use-setup-poster.webp",
    duration: "2:32",
    steps: [
      "A new install opens the setup wizard, which has four short steps.",
      "Organisation: enter the setup code, which whoever installed the app finds in the server log, and your organisation's name.",
      "First Admin: your name and email address. You sign in with this address; there are no passwords.",
      "Email: your mail server details, which your IT provider or email host can give you. Send a test email and check it arrives before you go on.",
      "Finish: check the details and finish setup.",
      "Sign in with your email address. The app emails you a 6 digit code each time.",
      "The dashboard is empty to start with.",
      "In Settings, Branding, add your logo and header colour, and website footer text such as an Acknowledgement of Country. They show in the header straight away.",
      "In Settings, Defaults and numbering, check the units (metric), date format (YYYY-MM-DD), time zone, currency and number prefixes before you import any objects.",
      "Every object needs a location, so build the location tree next. Intake and On loan are built in. Add a building, then use Inside to add rooms, shelves and boxes. Turn on Public display for places visitors can see.",
      "In Settings, Users, invite your staff. Each person signs in with their own email. Have at least two Admins, so someone can always get in.",
      "Next: pick lists and user fields, then import or add your collection. The Getting started guide has every step.",
    ],
  },
  {
    id: "user-fields",
    title: "User fields",
    summary: "Add your own fields to objects, collections and stories, then fill them in on a record.",
    video: "/videos/user-fields.mp4",
    poster: "/videos/user-fields-poster.webp",
    duration: "1:20",
    feature: "/features/#user-fields",
    steps: [
      "An Admin opens Settings, User fields and presses Add field.",
      "They name the field and add a short description so staff fill it in the same way.",
      "They choose a data type: text, long text, number, date, yes or no, pick list or web link. A pick list keeps answers consistent, with one choice per line.",
      "They choose the record (objects, collections or stories) and the page section the field shows in.",
      "They add a date field the same way, and a Restricted field that only Admins can see. Restricted fields never go on the website or the open API.",
      "Each field gets a permanent id, such as UF-0001, used in CSV and JSON files and the open API.",
      "Staff fill the fields in when they edit a record, in the section the Admin chose.",
      "The values show on the record's Summary.",
      "A field that is no longer needed can be retired. Its values are kept and come back if it is restored.",
    ],
  },
];
