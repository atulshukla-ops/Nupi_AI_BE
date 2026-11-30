/**
 * Daily greetings per team: a short line and a motivating, practical quote.
 * Picked deterministically by day-of-year so everyone on a team sees the same
 * one for the day and it changes tomorrow.
 */
import type { UserType } from "@/shared/types";

export interface Greeting { line: string; quote: string; by: string }

const G: Record<UserType, Greeting[]> = {
  founder: [
    { line: "Clear thinking is the job today.", quote: "If you can't explain the decision in two sentences, you haven't made it yet.", by: "Orbit" },
    { line: "Protect the morning for the one thing that matters.", quote: "Focus is saying no to a hundred good ideas.", by: "Steve Jobs" },
    { line: "Your team reads your energy before your email.", quote: "The standard you walk past is the standard you accept.", by: "David Morrison" },
    { line: "Ship the decision, then improve it.", quote: "A good plan violently executed now is better than a perfect plan next week.", by: "George S. Patton" },
    { line: "Ask one more question before you answer.", quote: "It is not the answer that enlightens, but the question.", by: "Eugène Ionesco" },
    { line: "Momentum compounds.", quote: "Make something people want. Everything else is detail.", by: "Paul Graham" },
    { line: "Lead with the number, then the story.", quote: "What gets measured gets managed.", by: "Peter Drucker" },
  ],
  legal: [
    { line: "Precision is kindness to your future self.", quote: "The clause you read twice today is the dispute you avoid next year.", by: "Clause" },
    { line: "Slow is smooth, smooth is fast.", quote: "In law, the shortest route is the careful one.", by: "Clause" },
    { line: "Every redline is a risk you chose not to carry.", quote: "An ounce of prevention is worth a pound of cure.", by: "Benjamin Franklin" },
    { line: "Plain words win rooms.", quote: "If you can't say it simply, you don't understand it well enough.", by: "Albert Einstein" },
    { line: "Trust the checklist.", quote: "Discipline is choosing between what you want now and what you want most.", by: "Abraham Lincoln" },
    { line: "Your 'verify with counsel' is a feature, not a hedge.", quote: "Certainty is the enemy of good judgement.", by: "Clause" },
    { line: "Read the whole thing.", quote: "The devil is in the details, and so is the deal.", by: "Clause" },
  ],
  marketing: [
    { line: "Make one person feel seen today.", quote: "People don't buy what you do; they buy why you do it.", by: "Simon Sinek" },
    { line: "The first line does all the work.", quote: "On average, five times as many people read the headline as read the body copy.", by: "David Ogilvy" },
    { line: "Clarity beats clever.", quote: "Simple can be harder than complex, but it's worth it.", by: "Steve Jobs" },
    { line: "Test two hooks, keep the winner.", quote: "Creativity is intelligence having fun.", by: "Albert Einstein" },
    { line: "Say less, mean more.", quote: "Good marketing makes the company look smart. Great marketing makes the customer feel smart.", by: "Joe Chernov" },
    { line: "Ship the post, learn from the numbers.", quote: "Done is better than perfect.", by: "Sheryl Sandberg" },
    { line: "Write like you talk to a friend who's busy.", quote: "Nobody reads ads. People read what interests them.", by: "Howard Gossage" },
  ],
  sales: [
    { line: "Every call is a chance to listen.", quote: "You have two ears and one mouth. Use them in that proportion.", by: "Dash" },
    { line: "Follow up today; most deals die of silence.", quote: "The fortune is in the follow-up.", by: "Jim Rohn" },
    { line: "Sell the outcome, not the feature.", quote: "People don't want a quarter-inch drill. They want a quarter-inch hole.", by: "Theodore Levitt" },
    { line: "One clear next step beats three maybes.", quote: "Action is the foundational key to all success.", by: "Pablo Picasso" },
    { line: "Objections are interest in disguise.", quote: "Every no brings you closer to a yes.", by: "Dash" },
    { line: "Know their channel better than they expect.", quote: "Preparation is the difference between a pitch and a conversation.", by: "Dash" },
    { line: "Be the easiest person to buy from.", quote: "Make it simple. Make it memorable. Make it inviting to look at.", by: "Leo Burnett" },
  ],
  hr: [
    { line: "Someone needs a kind word today. Find them.", quote: "People will forget what you said, but never how you made them feel.", by: "Maya Angelou" },
    { line: "Fairness is a daily practice.", quote: "Culture is what happens when the manager leaves the room.", by: "Haven" },
    { line: "Clarity is care.", quote: "The single biggest problem in communication is the illusion that it has taken place.", by: "George Bernard Shaw" },
    { line: "Hire for slope, not just intercept.", quote: "Train people well enough so they can leave; treat them well enough so they don't want to.", by: "Richard Branson" },
    { line: "Listen first, then write.", quote: "Most people do not listen with the intent to understand; they listen with the intent to reply.", by: "Stephen Covey" },
    { line: "Small rituals build big teams.", quote: "Take care of your people and they will take care of the business.", by: "Haven" },
    { line: "A conversation beats a policy email.", quote: "Feedback is a gift. Wrap it carefully.", by: "Haven" },
  ],
  qa: [
    { line: "Assume it breaks. Prove it doesn't.", quote: "Testing shows the presence, not the absence of bugs.", by: "Edsger Dijkstra" },
    { line: "The edge case you write today saves a weekend.", quote: "Quality is not an act, it is a habit.", by: "Aristotle" },
    { line: "Reproduce first, theorise second.", quote: "Debugging is twice as hard as writing the code in the first place.", by: "Brian Kernighan" },
    { line: "Evidence over opinion.", quote: "In God we trust; all others must bring data.", by: "W. Edwards Deming" },
    { line: "Be the user who clicks twice.", quote: "A user will find the one path you didn't test.", by: "Pixel" },
    { line: "Clear steps, clear expected, clear actual.", quote: "The bug report you write is the fix you get.", by: "Pixel" },
    { line: "Curiosity is the best test tool.", quote: "Judge a man by his questions rather than his answers.", by: "Voltaire" },
  ],
  finance: [
    { line: "Tie the totals before you tell the story.", quote: "Revenue is vanity, profit is sanity, cash is king.", by: "Ledger" },
    { line: "Precision earns trust.", quote: "Beware of little expenses; a small leak will sink a great ship.", by: "Benjamin Franklin" },
    { line: "Show the working; the reader will thank you.", quote: "Accounting is the language of business.", by: "Warren Buffett" },
    { line: "Separate timing from trend.", quote: "Not everything that counts can be counted, and not everything that can be counted counts.", by: "William Bruce Cameron" },
    { line: "Flag the assumption, own the number.", quote: "Plans are nothing; planning is everything.", by: "Dwight D. Eisenhower" },
    { line: "Close clean, sleep well.", quote: "Do the hard jobs first. The easy jobs will take care of themselves.", by: "Dale Carnegie" },
    { line: "Cash today, opportunities tomorrow.", quote: "Price is what you pay. Value is what you get.", by: "Warren Buffett" },
  ],
};

export function greetingFor(type: UserType, date = new Date()): Greeting {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start.getTime()) / 86400000);
  const list = G[type];
  return list[day % list.length];
}

export function timeGreeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Working late";
}
