// What's new: shown on /changelog, newest first. Add an entry in the same
// commit as any change people will notice, written for them (what they can
// do now, not how it was built). The account menu shows "New" until the
// latest entry has been seen in this browser.

export type Release = {
  /** "2026-12-08": the day it went live. */
  date: string;
  title: string;
  items: string[];
  /** The GitHub issue it came from, if someone asked for it. */
  issue?: number;
};

export const CHANGELOG: Release[] = [
  {
    date: "2026-12-11",
    title: "Your best streak of the year",
    items: [
      "Monthly streak on Stats now shows your best run of the selected year, with the months it started and ended, and the calendar shows that year's twelve months.",
      "With All years selected, a run that carries over the new year counts in full: shows in Nov, Dec and Jan make a 3-month streak.",
    ],
  },
  {
    date: "2026-12-10",
    title: "Festivals on your Wrapped",
    items: [
      "Your Wrapped card has a wristband for each festival you went to that year, with its dates, who headlined (or your best-rated artist if you didn't mark a headliner) and how many artists you saw.",
      "Shared Wrapped links show the wristbands too, and the link preview says how many festivals you went to.",
    ],
  },
  {
    date: "2026-12-10",
    title: "Pictures for imported shows",
    items: [
      "Shows you imported from a CSV now get their artist pictures and genres, filled in the next time you open your diary. Anything you already set is left as it is.",
      "A CSV row with no rating is imported at 8, like a show logged by hand.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Festivals",
    items: [
      "Shows have a Festival field. Artists you saw at the same festival in the same year end up on one page, day by day, with your average rating, songs heard and artist of the weekend.",
      "Tap the crown next to an artist on a festival's page to mark who headlined. You can pick more than one.",
      "Festival shows name the festival next to the venue wherever a show's place appears: your diary, highlights, memories, Wrapped and more.",
      "At a festival nobody is an opening act: festival shows drop \"Support act for…\" notes and openers, and list the other artists you saw that day instead.",
      "The new Festivals page (from your Diary) lists every festival you've been to, year by year, with how many, your most visited one and your best weekend.",
      "Log a festival from the Festivals page: name it, then tick the shows you already logged there (search them by artist, venue, city or year, whatever venue they're under) or add the artists you saw. Its dates come from the shows you pick. A festival's page can pull in more logged shows the same way.",
      "Festivals you already logged as separate shows are also spotted for you: name one and its artists are grouped in a tap.",
      "Logging another artist at the same place that weekend offers the festival for you, and festival artists no longer trip the duplicate warning.",
      "Stats has a Festivals section, and the festival comes along in CSV import and export.",
      "In Stats, a year with no new cities shows how many new venues you went to, instead of a 0 next to them.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Copy a setlist",
    items: [
      "Shows with a setlist have a Copy setlist button. It copies the artist, venue and date, then every song on its own numbered line, ready to paste in a message or a notes app.",
    ],
  },
  {
    date: "2026-12-09",
    title: "A tidier wishlist",
    items: [
      "Logging a show (or marking one attended) takes that artist off your wishlist, openers included.",
      "Artists you've already seen live can't be added to the wishlist.",
      "Artists you have tickets for show \"Tickets in hand\" with the date.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Friends' tickets and quicker diaries",
    items: [
      "Tap a friend's show (in their diary, on your Wishlist, in their stats, or under With you) to open their ticket: setlist, notes, photos and videos, read-only. If you were there too, it links to your own ticket.",
      "Long diaries get a strip of years that stays at the top as you scroll. Tap a year to jump straight to it.",
      "Back buttons now take you to where you were: from a show, a friend's diary or stats, and when you cancel or finish editing a show.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Fixes",
    items: [
      "Back on a show now returns you to where you were in your diary (or wherever you opened it from), instead of the top.",
      "Artist suggestions on the Wishlist are no longer hidden behind the Add ticket.",
    ],
  },
  {
    date: "2026-12-09",
    title: "A wishlist for artists",
    items: [
      "The new Wishlist tab keeps the artists you want to see live, no particular show needed. Add a note to remember why.",
      "Each artist says which friends have already seen them, where, and how they rated it, and which friends want to see them too.",
      "When you log a show of an artist on your wishlist, they come off it by themselves.",
    ],
  },
  {
    date: "2026-12-09",
    title: "On this day, and a smarter search",
    items: [
      "Your diary opens with the shows you saw on this date in earlier years, or that week when nothing lines up exactly.",
      "Diary search now finds songs from your setlists, words in your notes, openers, countries, genres, years and friends who were there. When a show matched on a song or a note, its row shows it.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Delete your account yourself",
    items: [
      "Delete your account from the bottom of your profile. Your shows, photos and videos, friendships, Spotify link and shared Wrapped cards go with it, straight away.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Ask for features",
    items: [
      "Got an idea for Concertly? The bottom of What's new now has a link to open an issue on GitHub and tell us what you'd like it to do.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Artist countries you can trust",
    items: [
      "Where an artist is from is now matched to the exact artist you logged (through their Spotify profile), so bands that share a name with someone else stop getting the wrong flag.",
      "When it can't tell for sure, Concertly leaves the country blank instead of guessing.",
      "Add or fix an artist's country yourself: tap \"Artist from\" on a show, or \"add them\" under Artists from in Stats. Your picks show as flags everywhere and only you see them.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Wrapped links preview as your card",
    items: [
      "Sharing your Wrapped link on WhatsApp, Instagram or anywhere with link previews now shows your ticket card, in your colour, instead of the Concertly home page.",
    ],
  },
  {
    date: "2026-12-09",
    title: "Sharing your Wrapped works again",
    items: [
      "Copy link, WhatsApp and Instagram on Wrapped make a share link again, whichever colour your card is.",
      "The shared page keeps your card's colour, and sharing the same card twice reuses one link.",
      "The card's stub links to Concertly, and the shared card page has a Try Concertly button, so friends who see it can check the app out.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Prices in any currency",
    items: [
      "A ticket price has a currency. It starts as the currency of the show's country, and you can pick another.",
      "Each show's ticket shows its price in the currency you paid.",
      "Spend and Wrapped add everything up in the currency most of your tickets are in, converting the rest at today's rates.",
      "CSV export and import include each price's currency.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Compare, tidied up",
    items: [
      "Compare shows one genre list: each genre once, with everyone's bar side by side, and genres you share marked.",
      "Top artists in Compare are each person's top five, with the artist's photo.",
    ],
  },
  {
    date: "2026-12-08",
    title: "No more plain pop-ups",
    items: [
      "Making a Spotify playlist from a setlist happens on a taped-up sheet of paper, songs in marker, like the setlist itself.",
      "Notifications are little ticket stubs: amber when something worked, red when it didn't, green when a playlist lands in Spotify (with a button to open it).",
      "Delete confirmations, the setlist refresh and the artist picker are printed as tickets; deletes get a red band.",
      "Menus and pickers match the rest of the app.",
      "A wrong link shows a voided ticket instead of a bare 404, and the sign-in page hands you an all-access pass.",
      "The home page has a Log in button next to Get started, on phones too, and Get started opens the sign-up form.",
      "The Continue with Google button no longer sits in a white box on the dark sign-in page.",
      "Your profile is a member pass: each section is a ticket, and your name and username are written by hand.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Where your artists are from",
    items: [
      "Each show's ticket says where the artist is from, and Stats shows which countries your artists come from.",
      "Where an artist is from is found for more artists (Wikidata fills the gaps), and artists who share a name are told apart by their genre.",
      "Photos and videos on a show are pinned and taped up like polaroids.",
      "Add a show's setlist to Spotify as a playlist, right from the setlist.",
      "Shared shows on the Friends page are ticket stubs, like your diary.",
      "Compare on the Friends page lets you pick up to three friends at once, or none at all.",
      "What's new, Profile, Wrapped and the Privacy, Terms and Trust pages have a Back button to return to where you were.",
      "Flags for France, the UK, Germany and a few others show properly instead of letters.",
      "Top cities and venues on Stats show their country's flag.",
      "\"The ones you keep coming back to\" shows a flag and year for each time you saw them.",
      "Back again on Stats shows the flag of where you last saw each artist.",
      "With All years selected, Busiest month and Monthly streak cover every year: the month you go out most, your record month and your best run ever.",
      "Tapping a friend opens their diary, with their stats and Compare one tap away.",
      "Top countries show big flags, and Spend shows your total as a ticket, this year by month, your priciest night and every ticket on one line.",
      "Stats highlight cards show your genre mix, your busiest month and your streak at a glance.",
      "Spend by year marks a few cheeky milestones, from \"Was that rent?\" to \"Could've bought a guitar\".",
      "Genre mix on Stats is one colour strip of genre families: tap a family to see the genres inside.",
      "Comebacks, milestones and the longest wait between shows on Stats are now drawn as timelines and tickets.",
      "Your Wrapped card is filled in by hand, with snapshots of your three best nights, and the Wrapped page now matches the rest of the app.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Concertly looks like a ticket",
    items: [
      "A new look: deep plum, warm white and ticket amber, with a new logo, a ticket stub with a sound wave punched through it.",
      "Each show page is now a ticket, with the setlist and your notes handwritten on paper.",
      "Your diary shows past shows as torn stubs and upcoming ones as whole tickets.",
      "Your Wrapped card is a ticket stub for the year.",
      "What's new and Privacy & data are in the account menu.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Colourful stats and ratings",
    items: [
      "Stats open with highlight cards: your best show, the artist you saw most, your busiest month and your streak.",
      "Ratings are coloured by score everywhere, from red for a poor night to green for the best.",
      "Log a show now sits on the diary page, next to search.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Friends, together",
    items: [
      "A Together list on each friend's page shows the gigs you both went to.",
      "Stats has a year switcher, and the log flow is three steps: artist, gig, your take.",
    ],
  },
];

const LATEST_CHANGE = CHANGELOG[0]?.date ?? "";
const SEEN_KEY = "concertly-changes-seen";
const SEEN_EVENT = "concertly-changes-seen";

export function changesSeen(): boolean {
  try {
    return (localStorage.getItem(SEEN_KEY) ?? "") >= LATEST_CHANGE;
  } catch {
    // Storage blocked: don't nag about something we can't remember.
    return true;
  }
}

export function markChangesSeen() {
  try {
    localStorage.setItem(SEEN_KEY, LATEST_CHANGE);
  } catch {
    // Storage blocked: nothing to remember.
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

export function onChangesSeen(cb: () => void): () => void {
  const storage = (e: StorageEvent) => e.key === SEEN_KEY && cb();
  window.addEventListener(SEEN_EVENT, cb);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(SEEN_EVENT, cb);
    window.removeEventListener("storage", storage);
  };
}
