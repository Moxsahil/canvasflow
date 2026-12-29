import { PLAN_ALLOWANCES } from '@canvasflow/types';
import { LegalDocument, type LegalSection } from '@/components/legal/legal-document';
import { CONTACT, MINIMUM_AGE, OPERATOR } from '@/lib/legal';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('/privacy', {
  title: 'Privacy Policy — CanvasFlow',
  description: 'What CanvasFlow collects, why, who handles it, and your rights over it.',
});

/** Move this whenever the text below changes: the page tells readers it did. */
const LAST_UPDATED = '2026-12-29';

const privacyEmail = <a href={`mailto:${CONTACT.privacy}`}>{CONTACT.privacy}</a>;
const supportEmail = <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a>;

/**
 * Every statement here is one the product keeps today. Google is asked for
 * `openid email profile` and GitHub for `read:user user:email`, and neither
 * provider's tokens are stored. Sessions keep the device and a location from
 * Cloudflare's headers; the audit log keeps the IP address and device.
 * Cleanup jobs remove failed sign-ins and reset requests after 24 hours and
 * email links after 7 days. A deleted board waits in the Recycle bin, where it
 * can be restored for 30 days or deleted for good by hand
 * (packages/db/src/access/board-trash.ts), and a daily job erases it, pictures
 * and all, once its 30 days are up (.github/workflows/purge-deleted-boards.yml).
 * Versions of a board are saved beside it and pruned daily by plan
 * (packages/db/src/access/board-versions.ts).
 * Nothing yet removes guest rows, the audit log, notification records or answered
 * invitations — the retention section says exactly that. Daily counts of who
 * changed which board go after 35 days, when the weekly digest runs. An AI
 * request carries the words typed and, to change a diagram, that diagram; to
 * expand a mind map topic, the topics around it; to explain a load test, the
 * boxes, arrows and results (services/api-gateway/src/modules/ai-diagrams). Usage analytics goes to PostHog's EU
 * cloud only after a yes saved on the account: the editor sends a short list
 * of named events (apps/editor/src/analytics), with page addresses stripped,
 * keeps PostHog's id in local storage rather than a cookie, and deletes it on
 * a no; the project discards IP addresses. The board at the editor's own
 * address, drawn on without an account, never leaves the browser
 * (apps/editor/src/local). The website (apps/web, not the editor) also runs
 * Vercel Web Analytics and Speed Insights for everyone: no cookies, no account
 * ID, visitors counted by a hash Vercel discards daily. Change the product,
 * change this.
 */
const SECTIONS: LegalSection[] = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    body: (
      <>
        <p>
          CanvasFlow is run by {OPERATOR.name}, an individual based in India (“we”, “us”, “our”). We
          decide how and why your personal data is used. Under India’s Digital Personal Data
          Protection Act, 2023, that makes us its “Data Fiduciary”.
        </p>
        <p>For anything about your privacy, email {privacyEmail}.</p>
      </>
    ),
  },
  {
    id: 'what-we-collect',
    title: 'What we collect',
    body: (
      <>
        <p>Only what CanvasFlow needs to work:</p>
        <ul>
          <li>
            <strong>Your account:</strong> your name, username, email address and password. We store
            the password only as a one-way hash, so we can’t read it. Also your profile photo if you
            upload one, your cursor colour, and when you agreed to our Terms of Service and which
            version.
          </li>
          <li>
            <strong>If you sign in with Google or GitHub:</strong> your account ID with them, your
            email address, your name and a link to your profile photo. We ask them for nothing more,
            and we don’t keep their access tokens.
          </li>
          <li>
            <strong>What you create:</strong> your boards and everything on them, comments included,
            images you upload, your library, slide templates you save, board and workspace names,
            who you share boards with and the access you gave them, requests people make to join
            your boards, share links (stored only as a hash), and which boards you let other
            websites embed.
          </li>
          <li>
            <strong>Links you put on a board:</strong> when you paste a link, our server visits that
            page to read its title, a short description and its picture for the link card. We keep
            that preview and show it to anyone who pastes the same link. The site sees our server,
            not you. Embedded pages, such as a video, load from their own site in the browser of
            whoever opens the board, so that site sees them as it would on its own pages.
          </li>
          <li>
            <strong>People you invite:</strong> the email address you send a workspace invitation
            to, who sent it, and whether it was accepted.
          </li>
          <li>
            <strong>What you ask AI to do:</strong> AI features run only when you use them, and send
            Anthropic, whose AI does the work, only what that request needs:
            <ul>
              <li>to draw a diagram or mind map: the description you type;</li>
              <li>
                to change one it made: your request and that diagram or mind map, words included;
              </li>
              <li>
                to suggest ideas for a mind map topic: that topic, the ones above it and the ones
                already under it;
              </li>
              <li>
                to explain a load test: the names and settings of the boxes in it, the labels on its
                arrows, and the results.
              </li>
            </ul>
            We don’t send your name, your email address or the rest of the board. Our servers don’t
            keep what was sent. We keep only how many times you’ve used AI each month, to apply your
            plan’s limit.
          </li>
          <li>
            <strong>Board activity:</strong> which boards you changed on which days, and how many
            changes you made. The weekly summary is built from it.
          </li>
          <li>
            <strong>Notifications:</strong> which emails you want, and a record of what you were
            notified about, who did it, where, and whether we emailed you.
          </li>
          <li>
            <strong>If you buy a plan:</strong> you pay Polar, our payment provider, and your card
            and billing details go to Polar and its payment processor, never to us. From Polar we
            keep which plan your workspace has, how often it’s paid, how many seats it has, when it
            renews or ends and whether a payment failed. When you open Settings → Billing, we show
            your card’s brand, last four digits and expiry date and your invoices, read from Polar
            each time rather than stored.
          </li>
          <li>
            <strong>If you join a board as a guest:</strong> the name you type, and which board you
            joined.
          </li>
          <li>
            <strong>Security records:</strong> for each device you sign in on, the device and
            browser, an approximate location (city and country, worked out from your IP address by
            our network provider) and when it was last used. We also keep a security log of
            important events, such as signing in and out, password changes and resets, creating,
            sharing or deleting boards, and changes to workspaces and their members, with the IP
            address and device each came from. Failed sign-in attempts are stored against a
            scrambled (hashed) form of the email address used.
          </li>
          <li>
            <strong>Usage analytics, only if you allow it:</strong> which features you use, such as
            the tools you pick, boards you create, and when you share, export or comment; whether
            you use a pen, touch or a mouse; and your browser, device type and screen size. Each
            record carries your account ID and the kind of page you were on, never the page’s
            address. It never includes what’s on your boards, board or file names, comment text,
            your name or your email address, and we don’t keep your IP address with it. We don’t
            record your screen or every click.
          </li>
          <li>
            <strong>Website visits and speed:</strong> on our website (not the editor), Vercel
            counts which pages are visited, where visitors came from, their country, browser and
            device type, and how fast each page loads. It sets no cookies, doesn’t link a visit to
            your account, and tells visitors apart only for a day, by a scrambled value it then
            throws away.
          </li>
        </ul>
        <p>
          We don’t use advertising or tracking tools, and we don’t buy data about you from anyone.
          Usage analytics in the editor is off unless you turn it on.
        </p>
      </>
    ),
  },
  {
    id: 'how-we-use-it',
    title: 'How we use it',
    body: (
      <>
        <ul>
          <li>
            <strong>To run your account:</strong> to create it, sign you in and keep you signed in.
          </li>
          <li>
            <strong>To provide CanvasFlow:</strong> to store and sync your boards, and show them to
            you and the people you share them with.
          </li>
          <li>
            <strong>To email you about your account:</strong> to confirm your address, reset your
            password, and warn you about security events such as a password change.
          </li>
          <li>
            <strong>To email you about your boards and workspaces:</strong> when someone mentions
            you in a comment (with what they wrote), joins through you, changes what you can do,
            invites you to a workspace or offers you its ownership, and with a weekly summary if you
            turn it on. You can turn off everything here except invitations and ownership offers in{' '}
            <strong>Settings → Notifications</strong>. We don’t send marketing emails.
          </li>
          <li>
            <strong>To keep things secure:</strong> to show you where you’re signed in, stop misuse
            such as password guessing, and investigate problems.
          </li>
          <li>
            <strong>To improve CanvasFlow,</strong> if you allow usage analytics: to see which
            features are used and where people get stuck.
          </li>
          <li>
            <strong>To answer you</strong> when you contact us.
          </li>
          <li>
            <strong>To meet our legal duties,</strong> such as answering lawful requests and keeping
            records the law requires.
          </li>
        </ul>
        <p>
          We use your data only for these purposes. We don’t sell it, use it for advertising, or use
          your boards to train AI. Nothing on your boards goes to an AI service unless you use an AI
          feature, and then only what’s listed under <a href="#what-we-collect">What we collect</a>.
        </p>
        <p>
          Under the DPDP Act, this is data you give us so you can use CanvasFlow, used only for
          that. Usage analytics is the one exception: we collect it only with your consent, which
          the editor asks for once. You can withdraw it as easily as you gave it, by turning off{' '}
          <strong>Usage analytics</strong> in <strong>Settings → Data &amp; Privacy</strong>.
        </p>
      </>
    ),
  },
  {
    id: 'who-we-share-it-with',
    title: 'Who we share it with',
    body: (
      <>
        <ul>
          <li>
            <strong>People you work with.</strong> The people you share a board with see what’s on
            it, and your name and profile photo. Your cursor moves live on their screens; we don’t
            save it. People in your workspaces and on your boards can see your username, and whoever
            runs a workspace or a board’s sharing can also see your email address.
          </li>
          <li>
            <strong>Anyone who sees a board you embed.</strong> If you turn on Embed on a website
            for a board, anyone who can see a page with its embed code can view what’s drawn on the
            board — its shapes, text, images and link cards — but not its comments, who is on it or
            who changed what. Turning it off stops every copy of the code at once.
          </li>
          <li>
            <strong>Service providers</strong> that run parts of CanvasFlow for us, and handle your
            data only to do that:
            <ul>
              <li>
                Vercel, which hosts the website and the editor, and counts website visits and page
                speed
              </li>
              <li>Fly.io, which runs our servers, in Singapore</li>
              <li>Neon, which stores our database, in Singapore</li>
              <li>Cloudflare, which protects our network and stores uploaded images and photos</li>
              <li>Resend, which sends our emails</li>
              <li>Polar, which sells our paid plans and takes payments, only if you buy one</li>
              <li>Zoho, which hosts the mailbox your emails to us arrive in</li>
              <li>
                Anthropic, whose AI draws diagrams and mind maps and explains load tests, only when
                you ask it to
              </li>
              <li>
                PostHog, which stores usage analytics in the European Union, only if you allow it
              </li>
              <li>Google and GitHub, only if you sign in with them</li>
            </ul>
          </li>
          <li>
            <strong>When the law requires it,</strong> or to protect the safety and rights of our
            users, the public or CanvasFlow.
          </li>
          <li>
            <strong>If a company takes over CanvasFlow.</strong> If we set up a company to run
            CanvasFlow, as our <a href="/terms">Terms of Service</a> allow, your data moves to it
            under this policy.
          </li>
        </ul>
        <p>We don’t sell or rent your personal data to anyone.</p>
      </>
    ),
  },
  {
    id: 'where-it-is-stored',
    title: 'Where your data is stored',
    body: (
      <>
        <p>
          Our servers and database are in Singapore, and some providers, such as Cloudflare, Vercel
          and Resend, work through networks around the world. So when you use CanvasFlow, your data
          is stored and handled outside India. Usage analytics, if you allow it, is stored by
          PostHog in the European Union, and what you send to AI features is handled by Anthropic, a
          company in the United States.
        </p>
        <p>
          Indian law allows this, and lets the government restrict transfers to particular
          countries. We’ll follow any such restriction.
        </p>
      </>
    ),
  },
  {
    id: 'how-long-we-keep-it',
    title: 'How long we keep it',
    body: (
      <>
        <ul>
          <li>
            <strong>Your account and the boards you own:</strong> until you close your account. We
            then delete them within 30 days, as our Terms of Service say.
          </li>
          <li>
            <strong>Boards you delete:</strong> moved to the Recycle bin, where you can restore them
            for 30 days or delete them for good straight away. After 30 days, we delete them for
            good, with their pictures.
          </li>
          <li>
            <strong>Earlier versions of your boards:</strong> as you draw, we save copies of the
            drawing, so something you’ve since erased can remain in one. Depending on the
            workspace’s plan, we keep them for {PLAN_ALLOWANCES.free.historyDays} days,{' '}
            {PLAN_ALLOWANCES.pro.historyDays} days, or as long as the board exists, and for 30 days
            longer after a move to a smaller plan. The latest version from before that stays until a
            newer one takes its place. They’re deleted with the board.
          </li>
          <li>
            <strong>Your library and slide templates:</strong> until you delete them or close your
            account.
          </li>
          <li>
            <strong>What you send to AI features:</strong> not kept on our servers. Anthropic may
            keep it for a limited time under its own terms.
          </li>
          <li>
            <strong>Board activity:</strong> about six weeks.
          </li>
          <li>
            <strong>Notification records:</strong> until you close your account.
          </li>
          <li>
            <strong>Workspace invitations:</strong> kept as a record of who invited whom, until the
            workspace is deleted. When you close your account, invitations sent to your address are
            deleted.
          </li>
          <li>
            <strong>Guest names:</strong> kept with the board the guest joined. They aren’t deleted
            automatically yet.
          </li>
          <li>
            <strong>Signed-in devices:</strong> until you sign out, and never longer than a year.
          </li>
          <li>
            <strong>The security log:</strong> kept to protect accounts, and not deleted
            automatically yet. When an account is closed, its entries stay but are no longer linked
            to it.
          </li>
          <li>
            <strong>Failed sign-in attempts and password-reset requests:</strong> 24 hours.
            Password-reset and email-confirmation links: 7 days.
          </li>
          <li>
            <strong>Usage analytics:</strong> up to one year. Turning it off stops anything new
            being recorded; to have what was already recorded deleted, email us.
          </li>
          <li>
            <strong>Emails you send us:</strong> as long as we need them to deal with what you
            asked.
          </li>
        </ul>
        <p>
          Our database provider keeps backups for a short time, so deleted data can remain in a
          backup until it expires.
        </p>
      </>
    ),
  },
  {
    id: 'cookies-and-storage',
    title: 'Cookies and storage on your device',
    body: (
      <>
        <p>
          We use only cookies that run CanvasFlow and its sign-in, none for advertising or
          analytics, which is why there’s no cookie banner:
        </p>
        <ul>
          <li>
            <strong>cf.access</strong> and <strong>cf.refresh</strong> keep you signed in.
          </li>
          <li>
            <strong>cf.guest</strong> keeps a guest on the board they joined, for up to 7 days.
          </li>
          <li>
            <strong>cf.oauth.next</strong> and <strong>cf.oauth.terms</strong> carry a Google or
            GitHub sign-in through the trip to that provider and back, for up to 10 minutes.
          </li>
          <li>
            <strong>cf.last-sign-in</strong> remembers whether this browser last signed in with
            Google, GitHub or a password, so the sign-in page can point it out. It doesn’t say which
            account, and lasts for up to a year.
          </li>
        </ul>
        <p>
          The editor also keeps copies of the boards you open in your browser, so they keep working
          offline and catch up when you reconnect, along with your editor settings and your past AI
          requests with the diagrams they made. Clearing your browser’s data for CanvasFlow removes
          them.
        </p>
        <p>
          You can also draw at app.canvasflowapp.com without an account. That board, and any
          pictures you add to it, are kept only in your browser: we never receive them, and clearing
          your browser’s data for CanvasFlow deletes them for good.
        </p>
        <p>
          If you allow usage analytics, the editor also keeps a random ID in your browser’s storage
          (not a cookie), so PostHog can tell one visit from the next. Nothing is stored before you
          allow it, and turning usage analytics off deletes it.
        </p>
      </>
    ),
  },
  {
    id: 'how-we-protect-it',
    title: 'How we protect it',
    body: (
      <>
        <ul>
          <li>Every connection to CanvasFlow is encrypted (HTTPS).</li>
          <li>
            Passwords are stored only as one-way hashes, and so are share links and the links in our
            emails.
          </li>
          <li>
            You can see the devices you’re signed in on, and sign out of all of them, in{' '}
            <strong>Settings → Account &amp; Security</strong>.
          </li>
          <li>Repeated sign-in attempts are limited, to stop password guessing.</li>
          <li>Only we can reach the systems that hold your data.</li>
        </ul>
        <p>
          No system is perfectly secure. If a breach affects your personal data, we’ll tell you and
          India’s Data Protection Board, as the law requires.
        </p>
      </>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: (
      <>
        <p>Wherever you live, you can:</p>
        <ul>
          <li>
            <strong>See your data:</strong> ask for a summary of the personal data we hold about
            you, and who we’ve shared it with.
          </li>
          <li>
            <strong>Correct it:</strong> change your name and photo in Settings, or ask us to fix
            anything else.
          </li>
          <li>
            <strong>Export your boards:</strong>{' '}
            <strong>Settings → Data &amp; Privacy → Export all boards</strong> downloads every board
            you own, with its images, and your library. <strong>Save to…</strong> in the editor’s
            menu saves a copy of one board.
          </li>
          <li>
            <strong>Delete it:</strong> close your account in{' '}
            <strong>Settings → Data &amp; Privacy → Delete account</strong>, or ask us to.
          </li>
          <li>
            <strong>Withdraw consent</strong> to anything you consented to, such as usage analytics,
            which you can turn off in <strong>Settings → Data &amp; Privacy</strong>.
          </li>
          <li>
            <strong>Nominate someone</strong> to use these rights for you if you die or become
            unable to.
          </li>
        </ul>
        <p>
          To use any of these, email {privacyEmail} from the address on your account, so we know the
          request is yours. We’ll respond as quickly as we can, and within 90 days at most.
        </p>
      </>
    ),
  },
  {
    id: 'complaints',
    title: 'Complaints',
    body: (
      <>
        <p>
          If you’re unhappy with how we’ve handled your data, tell our Grievance Officer,{' '}
          {OPERATOR.name}, at {privacyEmail}. We’ll resolve your complaint within 90 days.
        </p>
        <p>
          If you’re still not satisfied, you can complain to the Data Protection Board of India.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        CanvasFlow is for people {MINIMUM_AGE} and over, as our{' '}
        <a href="/terms">Terms of Service</a> say, so we don’t knowingly collect data from children.
        If you think a child has an account, email {privacyEmail} and we’ll delete it.
      </p>
    ),
  },
  {
    id: 'changes-to-this-policy',
    title: 'Changes to this policy',
    body: (
      <p>
        We’ll update this policy when CanvasFlow changes. The date at the top shows when it last
        changed. If a change is significant, we’ll tell you by email or in the app before it takes
        effect.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        For anything about your privacy or your personal data, email {privacyEmail}. For help with
        your account, email {supportEmail}.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      updated={LAST_UPDATED}
      intro={
        <>
          <p>
            This policy explains what personal data CanvasFlow collects, why, who handles it for us,
            how long we keep it, and the rights you have over it. It covers the website at
            canvasflowapp.com and the editor at app.canvasflowapp.com.
          </p>
          <p>
            <strong>The short version:</strong> we collect what we need to run your account and your
            boards. We don’t sell your data, show ads, or use tracking tools. If you allow it, we
            count which features you use, to improve CanvasFlow, and you can turn that off at any
            time. You can ask to see, correct or delete your data at any time, and save copies of
            your boards whenever you like.
          </p>
        </>
      }
      sections={SECTIONS}
    />
  );
}
