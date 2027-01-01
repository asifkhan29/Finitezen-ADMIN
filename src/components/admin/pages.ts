import {
  Activity, BadgeCheck, Ban, Banknote, BarChart3, Bell, Bot, Brain, Briefcase, CalendarDays, Clock, Coins, CreditCard, FileText,
  Gauge, Gift, Globe2, History, Home, Inbox, Layers, LifeBuoy, Lightbulb, Link2, ListChecks, LogIn, Mail, MailCheck, MailPlus, MapPin,
  Megaphone, MessageSquare, Mic, Package, PenLine, Receipt, Rocket, Settings2, ShieldCheck, SlidersHorizontal, Smartphone, Star, Tags, ToggleRight, TrendingUp, Trophy,
  UserCog, Users, Zap, type LucideIcon,
} from "lucide-react";

/*
 * EVERY PAGE OF THE ADMIN, AND ITS PARTS, IN ONE PLACE.
 *
 * The menu (Shell.tsx), the banner on top of a page and its strip of parts
 * (page.tsx) are all drawn from this list. To add a part: add it here, then
 * give the page something to show for its id.
 *
 * `what` is the one plain sentence under the page's name; it changes with the
 * open part. Keep it under about 95 characters, so the strip below it never
 * jumps. `tips` open behind "Tips".
 */

export type Part = {
  /** In the address as ?tab=. The first part has none. */
  id: string;
  label: string;
  icon: LucideIcon;
  what: string;
  tips?: string[];
};

export type AdminPage = { path: string; title: string; icon: LucideIcon; parts: Part[] };

export const PAGES = {
  home: {
    path: "/",
    title: "Home",
    icon: Home,
    parts: [
      {
        id: "from",
        label: "Where from",
        icon: Megaphone,
        what: "Who came, signed up, was invited, bought and tried. Press a number to see who and when.",
        tips: [
          "Today starts at midnight on your own clock.",
          "Visitors have no names: we count them without knowing who they are. From the sign-up on, you see who it is.",
          "Not known: people who signed up before 29 December 2026, or whose browser said nothing.",
          "For someone who will talk about us, make a link of their own under Creator links.",
          "WhatsApp and some apps don't say where a link was, so those people count as direct.",
          "To see them apart, add a name to the link you share: finitezen.com/?utm_source=whatsapp",
        ],
      },
      {
        id: "live",
        label: "Live",
        icon: Zap,
        what: "Who is using the app at this moment, and who used it, how long and for what.",
        tips: [
          "Live means the app is open in front of them and they touched it in the last 5 minutes.",
          "Time counts only while they use it. A forgotten tab isn't counted.",
          "Someone who signs out, or loses the internet, stays on the list for up to a minute.",
          "Press a name to see every time that person used the app.",
        ],
      },
      {
        id: "today",
        label: "Needs a look",
        icon: ListChecks,
        what: "Only things someone should act on are listed.",
        tips: ["When it says All clear, nothing is waiting for you.", "Press a line to go to where you can fix it."],
      },
      {
        id: "did",
        label: "Who did what",
        icon: Users,
        what: "Who signed up, was here, tried and paid. Press a number to see the people.",
        tips: [
          "Today starts at midnight on your own clock.",
          "Everything counts on the day it happened: someone who signed up last month and paid today is in today's Paid.",
        ],
      },
      { id: "visits", label: "Visits", icon: CalendarDays, what: "How many people signed in each day." },
      { id: "plans", label: "Plans", icon: Layers, what: "How many people are on each plan." },
      { id: "use", label: "What people do", icon: Activity, what: "How much the app is being used." },
      { id: "places", label: "Countries", icon: Globe2, what: "Where people signed up from." },
      { id: "latest", label: "Latest", icon: Clock, what: "The last things that happened, newest first." },
    ],
  },
  people: {
    path: "/users",
    title: "People",
    icon: Users,
    parts: [
      {
        id: "everyone",
        label: "Everyone",
        icon: Users,
        what: "Everyone with an account. Press a person to see or change their account.",
        tips: [
          "Open a person to change their plan, give them credits, or suspend them.",
          "The two strips work together: “Suspended” and “Free” shows suspended people on Free.",
        ],
      },
      {
        id: "plans",
        label: "Who is on which plan",
        icon: BadgeCheck,
        what: "Which plan each person is on, how they got it, and when it ends.",
        tips: ["To change someone's plan, press their name."],
      },
      { id: "signins", label: "Sign-ins", icon: LogIn, what: "Every time someone signed in, newest first. Kept for 180 days." },
    ],
  },
  creators: {
    path: "/creators",
    title: "Creator links",
    icon: Link2,
    parts: [
      {
        id: "links",
        label: "Links",
        icon: Link2,
        what: "A link for each creator who talks about us, and who came, signed up and paid with it.",
        tips: [
          "Someone who opens the link and signs up within 30 days counts for it. If they opened two, the last one counts.",
          "It works on any page: add ?via=name to the address, like finitezen.com/our-plans?via=name",
          "Not the same as Refer and earn (under Credits), where users invite friends. These links give nobody credits.",
        ],
      },
    ],
  },
  messages: {
    path: "/messages",
    title: "Messages",
    icon: MessageSquare,
    parts: [
      {
        id: "support",
        label: "Help requests",
        icon: LifeBuoy,
        what: "People who asked for help. Write or call them, and move each one from Pending to Working to Done.",
        tips: [
          "Working tells the others someone is on it. Done takes it off the waiting list; you can move it back.",
          "Screenshots open when you press them, so the list stays quick.",
        ],
      },
      { id: "feedback", label: "Feedback", icon: Star, what: "Stars and comments people left about the app." },
      {
        id: "needs",
        label: "What they hire for",
        icon: Lightbulb,
        what: "The jobs people hire for, and what they find hard about it.",
        tips: ["Press an industry to read only its answers. Press a name to open their account."],
      },
    ],
  },
  notifications: {
    path: "/notifications",
    title: "Notifications",
    icon: Bell,
    parts: [
      {
        id: "own",
        label: "Write your own",
        icon: Megaphone,
        what: "Write a message to everyone, or only to the plans you pick.",
        tips: ["It is saved as a draft first. Nobody sees it until you press Send."],
      },
      {
        id: "auto",
        label: "Automatic ones",
        icon: Zap,
        what: "Messages the app sends by itself, like when credits run low.",
        tips: ["Press Change on one to choose how it goes out, how often, and who gets it."],
      },
    ],
  },
  plans: {
    path: "/plans",
    title: "Plans",
    icon: Layers,
    parts: [
      {
        id: "sale",
        label: "Plans and prices",
        icon: Tags,
        what: "Pick a plan to see its price, what it includes, and whether it is on sale.",
        tips: [
          "Paid plans are sold in India for now, through Razorpay. A plan needs a Razorpay plan for India's price before anyone can buy it.",
          "What each plan includes is set under Limits here, and under Credits in the menu.",
        ],
      },
      {
        id: "limits",
        label: "Limits",
        icon: SlidersHorizontal,
        what: "How much each plan allows: mailboxes, sign-ins, hiring jobs and more.",
        tips: [
          "These are the things credits don't pay for, so they always apply.",
          "A change applies within ten seconds. Nothing is deployed.",
        ],
      },
      {
        id: "features",
        label: "Feature switches",
        icon: ToggleRight,
        what: "Open a feature to everyone, keep it for test users, or close it.",
        tips: ["A change applies within ten seconds. Nothing is deployed."],
      },
    ],
  },
  credits: {
    path: "/credits",
    title: "Credits",
    icon: Coins,
    parts: [
      {
        id: "profit",
        label: "Profit check",
        icon: TrendingUp,
        what: "Whether anything is sold for less than it costs us.",
        tips: ["It turns red if something loses money.", "Any change under Credits applies at once, for everyone."],
      },
      { id: "prices", label: "What features cost", icon: Tags, what: "How many credits each thing uses, what it costs us, and what we keep." },
      { id: "plans", label: "Credits in each plan", icon: Layers, what: "How many credits and mailboxes each plan gives every 30 days." },
      { id: "packs", label: "Top-up packs", icon: Package, what: "Extra credits people can buy when they run out." },
      {
        id: "invites",
        label: "Refer and earn",
        icon: Gift,
        what: "Credits people get for inviting friends, and new accounts we held back.",
        tips: [
          "Someone in a shared office wrote in? Find them under “Held back” and give them their free credits.",
        ],
      },
      { id: "settings", label: "Settings", icon: Settings2, what: "Turn credits on or off, and set what Free accounts get." },
    ],
  },
  money: {
    path: "/money",
    title: "Money",
    icon: Banknote,
    parts: [
      { id: "payments", label: "Money in", icon: CreditCard, what: "Every payment and refund, newest first." },
      {
        id: "taking",
        label: "Taking payments",
        icon: ToggleRight,
        what: "Whether Razorpay and Stripe can take new payments, and who can buy.",
        tips: ["If India can't buy a plan, the line under India says why, and what to fix first."],
      },
      {
        id: "costs",
        label: "Our costs",
        icon: Receipt,
        what: "What it costs us to run the app, day by day.",
        tips: ["These are estimates as the app runs. The providers' invoices are the real bill."],
      },
      { id: "ai", label: "AI costs", icon: Zap, what: "What the AI was used for, and what each use costs us." },
      { id: "accounts", label: "Costs per person", icon: UserCog, what: "Which accounts cost us the most." },
      { id: "prices", label: "Prices we pay", icon: Tags, what: "The prices the cost estimates are worked out with." },
    ],
  },
  agent: {
    path: "/agent",
    title: "Hiring agent",
    icon: Bot,
    parts: [
      {
        id: "jobs",
        label: "Jobs",
        icon: Briefcase,
        what: "Every hiring job. You can read them; only the owner can run, pause or approve one.",
      },
      { id: "results", label: "Results", icon: BarChart3, what: "What the hiring agent got done, and what its AI cost us." },
      { id: "candidates", label: "Candidates", icon: Users, what: "How far the people it found have got." },
      { id: "owners", label: "Who uses it most", icon: Trophy, what: "The accounts with the most hiring jobs." },
    ],
  },
  interviews: {
    path: "/interviews",
    title: "Interviews",
    icon: Mic,
    parts: [
      {
        id: "all",
        label: "All interviews",
        icon: ListChecks,
        what: "Every AI interview: scheduled, running or done, and who booked it. Press one to see it.",
        tips: [
          "Scheduled: the link works, or opens later. Not taken: the link closed and nobody came.",
          "No score: it ended, but too little was said to score it, so the recruiter reads it.",
          "What an interview used is counted from this version on. Older ones say not counted.",
        ],
      },
      { id: "results", label: "Results and cost", icon: BarChart3, what: "How they went, the credits taken, and what the AI and the voice cost us." },
      { id: "people", label: "Who books them", icon: Trophy, what: "The accounts with the most interviews, and what each one used." },
    ],
  },
  activity: {
    path: "/activity",
    title: "Activity",
    icon: Activity,
    parts: [
      { id: "cvs", label: "CVs saved", icon: FileText, what: "The last 100 CVs people saved, by email or upload." },
      { id: "emails", label: "Emails sent", icon: Mail, what: "The last 100 emails sent from people's mailboxes." },
      {
        id: "mailboxes",
        label: "Mailboxes",
        icon: MailCheck,
        what: "Every connected mailbox: who has it, whether it works, and removing one.",
        tips: [
          "We pay Nylas for each full mailbox, every month it is connected, paused or not. Light ones are free.",
          "People can only pause a full mailbox. If someone connected the wrong one, remove it here and they can connect another.",
          "When a paid plan ends, its mailboxes are removed at Nylas by themselves.",
        ],
      },
      {
        id: "light",
        label: "Light mailbox",
        icon: MailPlus,
        what: "The mailbox for the 7-day free trial: set it up here, then choose who can use it.",
      },
    ],
  },
  security: {
    path: "/security",
    title: "Security",
    icon: ShieldCheck,
    parts: [
      {
        id: "signins",
        label: "Who signed in",
        icon: LogIn,
        what: "Who is in this admin panel now, who signed in before, and who tried.",
        tips: [
          "Don't know one of them? Press “Sign out everywhere else”, then change the admin password on the server.",
          "A sign-in ends by itself when the panel isn't used for a while.",
        ],
      },
      {
        id: "step",
        label: "Second step",
        icon: Smartphone,
        what: "Ask for a code from your phone after the password, so the password alone isn't enough.",
      },
    ],
  },
  sales: {
    path: "/sales",
    title: "Sales agent",
    icon: Rocket,
    parts: [
      {
        id: "today",
        label: "Today",
        icon: ListChecks,
        what: "How far the goal is, what it did, what is wrong, and what waits for you.",
        tips: [
          "Off: it does nothing. Ask me: it finds and writes, and you press send. By itself: it does all of it.",
          "It looks at its own numbers every morning, puts right what it can and writes down what it did.",
          "The goal is counted in plans really paid by people it wrote to, never in mails sent.",
        ],
      },
      {
        id: "replies",
        label: "Replies",
        icon: Inbox,
        what: "Who wrote back, what they want, and the answer it suggests.",
        tips: [
          "A discount, a call, a complaint or anything unclear always waits for you.",
          "No and stop hold for good. Nobody who said it is written to again, whatever list they are on.",
          "Asked whether a person writes, it says that it is an AI assistant. That can't be switched off.",
        ],
      },
      {
        id: "people",
        label: "People",
        icon: Users,
        what: "Everyone it found and everyone you brought, and how far each of them got.",
        tips: ["Bring your own list with Bring people: paste a table or choose a CSV file.", "Tick people, or take everyone the list shows, to send them a mail of your own."],
      },
      {
        id: "mails",
        label: "Mails",
        icon: Mail,
        what: "Every mail, word for word: change it, send it to yourself first, copy it, stop it.",
        tips: ["Follow-ups go on by themselves until someone answers.", "A mail that didn't pass the checks waits here with the reason."],
      },
      {
        id: "linkedin",
        label: "LinkedIn",
        icon: Link2,
        what: "Messages it wrote for LinkedIn. You copy and send them, then say so here.",
        tips: ["LinkedIn closes accounts that send by robot, so this step stays with you. Ten take about ten minutes.", "Paste what they answered, and it goes on from there."],
      },
      {
        id: "problems",
        label: "Problems",
        icon: Lightbulb,
        what: "What goes wrong, why it thinks so, what it changed, and whether that helped.",
        tips: [
          "It looks for the reason itself, from what people wrote back and the numbers, and says how sure it is.",
          "“It helped” is only said when luck would hardly do the same. With few people it says that it is too early.",
          "What only you can change (the product, the price, the website) is marked “Needs you”.",
        ],
      },
      {
        id: "strategies",
        label: "Strategies",
        icon: Brain,
        what: "The ways it tries, what came of each, and what it learned. It never forgets one.",
        tips: [
          "A way that gets answers is given more people by itself.",
          "One is ended after about 40 people without anyone interested, or when too many say stop.",
          "Then it thinks up a new one. One like an old one is refused.",
        ],
      },
      {
        id: "prompts",
        label: "Prompts",
        icon: PenLine,
        what: "What it knows about the product and how it writes. Change it, try it, go back.",
        tips: ["Try writes one to a real person without sending or keeping it.", "The rules (stop when asked, no made-up numbers, the daily limit) are not in here, so they can't be changed by accident."],
      },
      {
        id: "report",
        label: "Report",
        icon: BarChart3,
        what: "From written to, to paid: by strategy, by where people came from, and what it cost.",
        tips: ["Someone counts as not answered after six days.", "Every Monday the week is written down here, and mailed to you when you gave an address."],
      },
      {
        id: "setup",
        label: "Setup",
        icon: Settings2,
        what: "The mailbox, the AI, where people are found, and how much it may do.",
      },
    ],
  },
} satisfies Record<string, AdminPage>;

/** The menu, in order. */
export const MENU: { label: string | null; pages: AdminPage[] }[] = [
  { label: null, pages: [PAGES.home] },
  { label: "People", pages: [PAGES.people, PAGES.creators, PAGES.messages, PAGES.notifications] },
  { label: "Marketing", pages: [PAGES.sales] },
  { label: "Plans and money", pages: [PAGES.plans, PAGES.credits, PAGES.money] },
  { label: "The app", pages: [PAGES.agent, PAGES.interviews, PAGES.activity, PAGES.security] },
];

/** One person's page (UserDetail.tsx). */
export const PERSON_PARTS: Part[] = [
  {
    id: "plan",
    label: "Plan",
    icon: BadgeCheck,
    what: "Their plan, and what you can do with it.",
  },
  { id: "credits", label: "Credits", icon: Coins, what: "What they have left, and giving, removing or refunding credits." },
  { id: "usage", label: "Usage", icon: Gauge, what: "What they've used, against what their plan allows." },
  { id: "activity", label: "Activity", icon: Activity, what: "When they used the app and for what, and their hiring jobs, CVs, emails and chats." },
  { id: "mailboxes", label: "Mailboxes", icon: MailCheck, what: "The mailboxes they connected." },
  { id: "feedback", label: "Messages", icon: Inbox, what: "Help requests and feedback they sent." },
  { id: "history", label: "History", icon: History, what: "When they signed in, and every change to their account." },
  {
    id: "account",
    label: "Suspend or delete",
    icon: Ban,
    what: "Stop them signing in, or remove their data for good.",
    tips: ["Suspending can be undone. Deleting can't."],
  },
];

/** One hiring job's page (AgentJob.tsx). */
export const JOB_PARTS: Part[] = [
  { id: "progress", label: "Progress", icon: MapPin, what: "How far it has got, and how much of its budget is used." },
  { id: "candidates", label: "Candidates", icon: Users, what: "Everyone it found for this job." },
  { id: "log", label: "What it did", icon: History, what: "The last 100 things the agent did, newest first." },
];

/** One interview (InterviewDetail.tsx). */
export const INTERVIEW_PARTS: Part[] = [
  { id: "about", label: "What happened", icon: ListChecks, what: "When it was booked and taken, and how it went." },
  { id: "used", label: "What it used", icon: Coins, what: "The credits it took, the AI tokens and voice it used, and what that cost us." },
];
