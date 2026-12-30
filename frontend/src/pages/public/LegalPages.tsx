import { Link } from 'react-router-dom'
import { PublicFooter, PublicNav } from '../../components/PublicChrome'
import { useBranding } from '../../lib/branding'

function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <PublicNav />
      <div className="section-shell max-w-3xl py-14">
        <p className="eyebrow">Legal</p>
        <h1 className="display-title mt-3 text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
        <div className="card mt-8 space-y-5 p-6 leading-relaxed text-ink-soft sm:p-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_p]:text-sm [&_li]:text-sm">
          {children}
        </div>
        <Link to="/" className="btn btn-secondary mt-6">Back to home</Link>
      </div>
      <PublicFooter />
    </div>
  )
}

export function PrivacyPage() {
  const { name, setting } = useBranding()
  return (
    <LegalShell title="Privacy policy" updated="20 December 2026">
      <p>{name} respects your privacy. This policy explains what we collect when you use our exam preparation platform, why we collect it, and the choices you have.</p>
      <h2>Information we collect</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Account details: your name, email address, mobile number and a securely hashed password.</li>
        <li>Preparation activity: test attempts, answers, time spent per question, scores, bookmarks and AI tutor conversations.</li>
        <li>Payment records: order references, amounts, coupon usage and status. Card and bank details are handled by our payment gateway and never stored on our servers.</li>
        <li>Support requests, contact messages and basic technical logs (IP address, browser details) used for security and abuse prevention.</li>
      </ul>
      <h2>How we use your information</h2>
      <p>We use this data to provide course access, score your tests, show analytics and leaderboards, deliver AI explanations, process payments, respond to support requests, and protect the platform against fraud or misuse.</p>
      <h2>AI features</h2>
      <p>When you request an explanation or ask the AI tutor a question, the relevant question text and your prompt are sent to the configured AI provider to generate a response. AI output is labelled, cached for reuse and never used to change official answer keys. Usage records are stored for cost tracking and quality review.</p>
      <h2>Sharing</h2>
      <p>We share data only with service providers needed to run the platform, such as our payment gateway, email/SMS delivery providers, AI provider and cloud hosting, and only to the extent required. We do not sell personal information.</p>
      <h2>Data retention and security</h2>
      <p>We keep account and attempt records while your account is active and as needed for legal and accounting purposes. Passwords are hashed, refresh tokens are stored as hashes, and administrative actions are audit-logged.</p>
      <h2>Your choices</h2>
      <p>You can update your profile from the student dashboard. To request access, correction or deletion of your data, write to <a className="link" href={`mailto:${setting('brand.supportEmail', 'support@group2.in')}`}>{setting('brand.supportEmail', 'support@group2.in')}</a>.</p>
    </LegalShell>
  )
}

export function DisclaimerPage() {
  const { name, setting } = useBranding()
  return (
    <LegalShell title="Disclaimer" updated="30 December 2026">
      <p>{name} is an independent exam-preparation platform for APPSC Group 2 aspirants. It is not affiliated with, endorsed by, or connected to the Andhra Pradesh Public Service Commission (APPSC) or any government body.</p>
      <h2>Practice content</h2>
      <p>All mock tests, questions, answer keys and explanations are prepared for practice only. They are not official question papers and do not guarantee selection, rank or any examination outcome. Always refer to the official APPSC notification and standard textbooks for the final syllabus, pattern and answer key.</p>
      <h2>Accuracy of questions</h2>
      <p>We work to keep every question, option, answer key and explanation accurate. If you find an error, use the <strong>Report question</strong> option during the test or answer review. Our exam team reviews every report and updates the question bank where needed.</p>
      <h2>AI-generated content</h2>
      <p>AI explanations and tutor replies are labelled as AI-generated, may occasionally be incomplete or incorrect, and never change the official answer key or your score. Cross-check AI content with standard reference material.</p>
      <h2>Third-party names and marks</h2>
      <p>Examination names, logos and trademarks mentioned on this platform belong to their respective owners and are used only to describe the preparation material. Payment processing, hosting and communication providers are independent third parties.</p>
      <h2>Acceptance</h2>
      <p>By using {name}, you accept this disclaimer in addition to our <Link className="link" to="/terms">Terms of use</Link> and <Link className="link" to="/privacy">Privacy policy</Link>. Questions about this disclaimer can be sent to <a className="link" href={`mailto:${setting('brand.supportEmail', 'support@group2.in')}`}>{setting('brand.supportEmail', 'support@group2.in')}</a>.</p>
    </LegalShell>
  )
}

export function TermsPage() {
  const { name } = useBranding()
  return (
    <LegalShell title="Terms of use" updated="20 December 2026">
      <p>By creating an account or purchasing a course on {name}, you agree to these terms. Please read them carefully.</p>
      <h2>Accounts</h2>
      <p>You must provide accurate details and keep your login credentials private. Accounts are for individual use. Sharing access or reselling content is not permitted and may lead to suspension.</p>
      <h2>Course access and payments</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Prices are shown per course before checkout. Current offer prices (₹499 for a single course and ₹799 for the combined Prelims + Mains course) are displayed on the course page and confirmed at checkout. The original list price is shown struck through for comparison.</li>
        <li>Unless stated otherwise, a purchase grants access to that single course for one full year (365 days) from payment confirmation, or the duration shown at checkout.</li>
        <li>Renewing an active course extends access from the current expiry date. Access to one course does not grant access to any other course.</li>
        <li>Payments are processed by our payment gateway. Access is activated only after server-side verification of payment.</li>
        <li>Coupons are subject to their stated validity, usage limits and conditions, and cannot be exchanged for cash.</li>
      </ul>
      <h2>Content and academic use</h2>
      <p>Questions, tests, explanations and other materials are provided for exam preparation. We work to keep content accurate, but we do not guarantee selection, rank or any exam outcome. Practice questions are not official question papers. AI-generated explanations are clearly labelled and may occasionally be incomplete; always verify with standard textbooks and official notifications.</p>
      <h2>Acceptable use</h2>
      <p>You agree not to copy, scrape, publish or resell platform content, interfere with the platform&apos;s operation, attempt to bypass access controls, or use AI features while a timed test is in progress.</p>
      <h2>Refunds and support</h2>
      <p>Refund requests are reviewed by our team according to the circumstances and applicable law. For any billing or access issue, raise a support ticket from your dashboard or contact us.</p>
      <h2>Changes</h2>
      <p>We may update these terms as the platform evolves. Material changes will be communicated through the platform. Continued use after an update means you accept the revised terms.</p>
    </LegalShell>
  )
}
