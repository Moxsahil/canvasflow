import {
  Code,
  Eye,
  Link2,
  MessageSquare,
  QrCode,
  RefreshCw,
  UserRound,
  UserX,
  Users,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/sharing-and-workspaces';

export const SHARING_AND_WORKSPACES: FeaturePageContent = {
  slug: 'sharing-and-workspaces',
  name: 'Sharing and workspaces',
  seo: {
    title: 'Share a Whiteboard and Work as a Team | CanvasFlow',
    description:
      'Send one link to let people view or edit a board. Bring your team into a workspace, choose who manages it, and pick the emails you get.',
  },
  headline: 'Let the right people in',
  intro:
    'Send a link when you need one person for ten minutes. Set up a workspace when you need the whole team every day.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'The Share window for a board called Street food night, with a live link and three people on the board',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'One link, on your terms',
      body: 'Choose whether people who join can edit or only view, and whether they need an account. Then start the session and send the link. Stop it, and nobody new can use it.',
      image: {
        base: `${IMAGES}/access`,
        alt: 'The Share window before a session starts, with the choice between Can view and Can edit open',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Bring the team into one place',
      body: 'A workspace keeps your boards together, and everyone in it can open and edit them. Invite people by email, as a member or as an admin.',
      image: {
        base: `${IMAGES}/members`,
        alt: 'The Members window with an email address ready to invite and three people listed with their roles',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Always clear who is in charge',
      body: 'Each workspace has one owner. Hand it to somebody else when things change, and it moves only once they accept. Admins can invite, remove and rename.',
      image: {
        base: `${IMAGES}/roles`,
        alt: 'Workspace settings showing the name, your role, the members and the button to hand the workspace over',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Only the emails you want',
      body: 'Hear when your access changes, when somebody mentions you, or when an invitation is accepted. Turn on a Monday summary if you like one. Each has its own switch.',
      image: {
        base: `${IMAGES}/emails`,
        alt: 'Email settings with switches for access changes, comment mentions, accepted invitations and a weekly digest',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'The details that keep a board safe',
    items: [
      {
        icon: QrCode,
        title: 'Scan to join',
        body: 'Show a QR code and people open the board on their phone.',
      },
      {
        icon: UserX,
        title: 'Take someone off',
        body: 'Remove a person from the board, and add them back if you change your mind.',
      },
      {
        icon: RefreshCw,
        title: 'Reset the link',
        body: 'Get a new link, and the old one stops letting people in.',
      },
      {
        icon: Eye,
        title: 'See who is here',
        body: 'The Share window shows who is on the board right now.',
      },
      {
        icon: UserRound,
        title: 'Guests welcome',
        body: 'Let people join without making an account, or turn that off.',
      },
      {
        icon: Link2,
        title: 'Point to one part',
        body: 'Copy a link to the shapes you mean, and the board opens there.',
      },
    ],
  },
  steps: {
    heading: 'Share your first board',
    items: [
      { title: 'Sign in', body: 'A shared board needs a free account to own it.' },
      { title: 'Open Share', body: 'The button is at the top right of every board.' },
      { title: 'Choose what people can do', body: 'Pick view or edit, and decide about guests.' },
      { title: 'Send the link', body: 'Start the session, then copy the link or show the code.' },
    ],
  },
  faq: [
    {
      question: 'Do people need an account to join my board?',
      answer:
        'Not if you allow guests. They open the link and join. You can also ask everyone to sign in.',
    },
    {
      question: 'Who can share a board?',
      answer:
        "The board's owner and the admins of its workspace. Other people can see who is on the board, but cannot let anyone in.",
    },
    {
      question: 'What is the difference between a link and a workspace?',
      answer: 'A link lets people onto one board. A workspace gives people every board in it.',
    },
    {
      question: 'Is a shared workspace free?',
      answer: 'Sharing a board by link is free. A shared team workspace is part of the Team plan.',
    },
    {
      question: 'How long does an email invitation last?',
      answer: 'Seven days. After that you can send it again.',
    },
    {
      question: 'What happens to a drawing when I remove the person who made it?',
      answer: 'It stays on the board. The person loses access, and the work does not go with them.',
    },
  ],
  related: [
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Draw together once everyone is in.',
      href: '/features/live-collaboration',
    },
    {
      icon: MessageSquare,
      name: 'Comments',
      body: 'Talk it through on the board.',
      href: '/features/comments',
    },
    {
      icon: Code,
      name: 'Export and embeds',
      body: 'Show a board to people who only need to look.',
      href: '/features/export-and-embeds',
    },
  ],
};
