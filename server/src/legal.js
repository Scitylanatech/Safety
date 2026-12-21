// Privacy policy and terms of use, served at /privacy and /terms.
// Keep these in step with what the app and server actually do. When you change them, update EFFECTIVE.
import { layout } from './pages.js';

const EFFECTIVE = '18 December 2026';
const CONTACT = process.env.CONTACT_EMAIL || 'info@scitylanalimited.com';
const mail = `<a href="mailto:${CONTACT}">${CONTACT}</a>`;

const style = `<style>
  .legal h1{font-size:1.6rem;margin:.2em 0 .1em}
  .legal h2{font-size:1.1rem;text-transform:none;letter-spacing:0;color:inherit;margin:28px 0 8px}
  .legal li{margin-bottom:6px}
  .legal table{border-collapse:collapse;width:100%;font-size:.95rem}
  .legal th,.legal td{border:1px solid #d0d5dd55;padding:8px;text-align:left;vertical-align:top}
  .legal nav a{margin-right:14px}
</style>`;

const nav = `<nav class="muted"><a href="/">SafeNg home</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a></nav>`;

export function privacyPage() {
  const body = `${style}<div class="legal">${nav}
<h1>Privacy policy</h1>
<p class="muted">Effective ${EFFECTIVE}</p>

<p>SafeNg is a personal safety app. It helps you alert people you trust when you are in danger, keep a safety watch, record details before a ride, and report crimes. This policy explains what information SafeNg collects, why, who can see it, and the choices you have. It covers the SafeNg app on the web, Android and iPhone, and the website www.safeng.ai.</p>

<h2>1. Who we are</h2>
<p>SafeNg is run by <b>Scitylana Limited</b>, a company in Nigeria. Scitylana Limited is the data controller for the personal data described here. Contact us at ${mail} about anything in this policy.</p>

<h2>2. The short version</h2>
<ul>
  <li>Most of what you set up (your name, SOS contacts, code phrase, photos and recordings) stays <b>on your phone</b> until you use a safety feature that needs to send it.</li>
  <li>When you raise an SOS, start a safety watch, share a ride or send a report, the information needed for that is sent to our server so your contacts (and, during an emergency, the SafeNg team) can help you.</li>
  <li>We do not sell your data, show ads, or use advertising or analytics trackers.</li>
  <li>You can ask us to see, correct or delete your data at any time by emailing ${mail}.</li>
</ul>

<h2>3. What we collect and why</h2>
<table>
  <tr><th>Information</th><th>When</th><th>Why</th></tr>
  <tr><td>Your name and, if you choose, your gender</td><td>Set in the app; sent with an SOS, safety watch or ride</td><td>So your contacts know who needs help, and to help responders</td></tr>
  <tr><td>Your SOS contacts: name, phone number, email (optional) and relationship</td><td>Sent with an SOS, a safety watch, a shared ride or a test SOS; backed up to your account if you sign in</td><td>To alert them, and so the SafeNg team can reach them in an emergency</td></tr>
  <tr><td>Your location (GPS) and, where available, an approximate address</td><td>During an SOS, a safety watch, a ride, or in a crime report. While an SOS, a shared ride or a safety watch is running, the app shares your live location as you move, for as long as SafeNg is open, until you end it</td><td>To show your contacts where you are on a live map and find the nearest police stations</td></tr>
  <tr><td>Video recordings with sound (from the back camera) or, where the camera is not available, audio recordings</td><td>Only during an active SOS, in short pieces</td><td>So your contacts can see and hear what is happening. During the recording the app may show a quiz on screen to keep it out of sight</td></tr>
  <tr><td>Photos of the vehicle, plate and driver</td><td>When you start a ride and choose to take them</td><td>So there is a record if something goes wrong</td></tr>
  <tr><td>Safety watch photos (for example a building, the person you are meeting, a vehicle or an ID) and the notes you add</td><td>When you take them during a safety watch</td><td>Kept on our server so they survive if your phone is taken. Shown to your SOS contacts only if an alert goes out (a missed check-in or an SOS), and to the SafeNg team. Only photograph people where it is safe and lawful to do so</td></tr>
  <tr><td>Game ideas you send from Brain break, with your name if you give it. Quiz scores stay on your phone</td><td>When you suggest a game</td><td>Read by the SafeNg team to choose new games and quizzes</td></tr>
  <tr><td>Crime reports: category, description, place, time, photos and audio</td><td>When you send a report</td><td>To record and pass on the report. If you report anonymously, it is not linked to your account</td></tr>
  <tr><td>Email address, your own phone number and, if you use Google sign-in, your Google name and picture</td><td>When you sign up (both are required to use SafeNg)</td><td>To sign you in, back up your contacts, email you a copy of your own alerts, and let the SafeNg team reach you in an emergency or about your plan</td></tr>
  <tr><td>A random install ID, device type (web, Android or iPhone), language, country, time zone and when you last opened the app</td><td>When the app starts</td><td>To run your account, send alerts in your language with your local emergency number and time, and count how many people use SafeNg</td></tr>
  <tr><td>If you join "Help people near me": your approximate location (to about 100 m) and a notification address for your browser</td><td>While SafeNg is open on your device, about every 10 minutes, until you switch it off</td><td>To alert you when someone within 5 km raises an SOS. It is never shown to other users. Switching it off deletes your saved location</td></tr>
  <tr><td>Morning emails: when we last sent you one, and whether you turned them off</td><td>If you sign in with an email</td><td>Each day a few signed-in users get a short prayer, safety reminders and tips, and how to donate. You can turn this off in Settings or with the link in any morning email</td></tr>
  <tr><td>Donations: the name, amount, date and bank reference you give us</td><td>When you donate and tell us about it</td><td>To thank you and keep our accounts. Donating is optional and gives no extra features</td></tr>
  <tr><td>Your plan and payment records (amount, date and reference)</td><td>When you pay for Silver or Gold</td><td>To give you the features you paid for. We do not receive or store bank card details</td></tr>
</table>
<p><b>Your code phrase</b> for voice alerts is stored only on your phone and is never sent to us. To listen for it, the app uses your phone's or browser's speech recognition. Some browsers (for example Chrome) and phones process speech on their maker's servers under that company's own privacy policy. SafeNg does not receive or keep what is heard.</p>

<h2>4. Our legal basis</h2>
<p>We process your data to provide the service you ask for (our contract with you), to protect your vital interests and those of others in an emergency, with your consent where we ask for it (for example access to your location, microphone and camera, which you can withdraw in your phone's settings), and for our legitimate interests in keeping SafeNg secure and working. This follows the Nigeria Data Protection Act 2023 and, where it applies, other data protection laws.</p>

<h2>5. Who can see your information</h2>
<ul>
  <li><b>Your SOS contacts</b> receive text messages and/or emails with your alert and a private link. Anyone who has that link can open the alert page, which shows your name, location, nearest police stations, video and audio recordings and ride photos. The links are long and random and are not listed or indexed anywhere, but please don't share them publicly.</li>
  <li><b>The hotspot map (Silver and Gold members)</b>: crime reports and SOS alerts are shown as counts for areas of about 500 m, with the report category and when they happened. It never shows names, contact details, photos, exact locations or whether an SOS is still going on.</li>
  <li><b>Nearby helpers (Gold plan SOS only)</b>: when a Gold member raises an SOS, SafeNg users within 5 km who joined "Help people near me" get a notification. They see the rough area (to about 500 m), how far away it is and what is happening, but not your name, contacts or exact location. If you photographed a vehicle for a ride, helpers signed in with a verified email can choose to view those car photos and the plate number; every view is recorded with who viewed it. If you don't want this, don't use the Gold plan's SOS while on a ride, or contact us.</li>
  <li><b>The SafeNg team</b> can see alerts, safety watches, reports and account details in our admin system, so we can help in an emergency, follow up reports, and run the service. During an SOS or missed check-in, team members may call, text, email or WhatsApp your contacts. Access is limited by role and logged.</li>
  <li><b>Police or emergency services</b>: we may share an alert or report with them when it is needed to protect someone's life or safety, when you ask us to, or when the law requires it.</li>
  <li><b>Service providers</b> who process data for us:
    <ul>
      <li>Render (hosting; our server and data are stored in Frankfurt, Germany)</li>
      <li>Brevo (sending emails)</li>
      <li>An SMS provider, when text alerts are switched on</li>
      <li>Google (only if you use Google sign-in)</li>
      <li>Your browser's push notification service (for example Google, Apple or Mozilla), which delivers "SOS near you" notifications to helpers</li>
      <li>OpenStreetMap services (we send coordinates, without your name, to find nearby police stations)</li>
      <li>Google Maps (opened when you or a contact taps a map link)</li>
    </ul>
  </li>
</ul>
<p>Some of these providers are outside Nigeria. When we transfer data abroad, we rely on safeguards allowed under the Nigeria Data Protection Act, such as contracts with the provider.</p>

<h2>6. How long we keep it</h2>
<p>We keep alerts, recordings, photos, reports and account data for as long as needed to provide SafeNg and to help with any follow-up, for example an investigation. If you ask us to delete your data, we will do so unless we must keep it by law or to protect someone's safety. Data on your phone stays there until you delete the app or clear its data.</p>

<h2>7. Your rights</h2>
<p>You can ask us to: tell you what data we hold about you and give you a copy; correct it; delete it; restrict or object to how we use it; and withdraw consent. Email ${mail} from the address you signed in with, or tell us your name and install details so we can find your data. We will reply within 30 days. If you are not happy with our answer, you can complain to the Nigeria Data Protection Commission (NDPC).</p>

<h2>8. Your SOS contacts</h2>
<p>When you add someone as an SOS contact, please tell them and make sure they are happy to receive your alerts. Contacts who no longer want SafeNg messages can email ${mail}, and we will help stop alerts to them.</p>

<h2>9. Security</h2>
<p>Data is sent over encrypted connections (HTTPS). Admin access needs a password and is limited by role, and actions are logged. No system is perfectly secure, so if we learn of a breach that affects you, we will tell you and the NDPC as the law requires.</p>

<h2>10. Children</h2>
<p>SafeNg is for people aged 18 and over. Anyone under 18 should use it only with the permission and help of a parent or guardian.</p>

<h2>11. Cookies and local storage</h2>
<p>The app saves your settings on your device (local storage). The website uses no advertising or tracking cookies. The admin system uses one cookie to keep team members signed in.</p>

<h2>12. Changes</h2>
<p>If we change this policy, we will update the date at the top and, for important changes, tell you in the app.</p>

<h2>13. Contact</h2>
<p>Scitylana Limited · ${mail}</p>
</div>`;
  return layout('SafeNg privacy policy', body, { index: true });
}

export function termsPage() {
  const body = `${style}<div class="legal">${nav}
<h1>Terms of use</h1>
<p class="muted">Effective ${EFFECTIVE}</p>

<p>These terms are an agreement between you and <b>Scitylana Limited</b> ("we", "us"), which runs SafeNg. By using the SafeNg app or website you agree to them. If you don't agree, please don't use SafeNg.</p>

<h2>1. SafeNg is not an emergency service</h2>
<p><b>SafeNg does not replace the police, ambulance or other emergency services.</b> If you are in danger and can do so safely, call your local emergency number (for example 112 in Nigeria and the EU, 911 in North America, 999 in the UK, 000 in Australia). SafeNg alerts people you choose, and our team may try to help, but we cannot promise that anyone will respond, or respond in time.</p>

<h2>2. Alerts can fail</h2>
<p>SafeNg depends on your phone, its battery, mobile network, internet connection, GPS, browser and app permissions, and on text-message and email providers. Messages may be late, blocked, marked as spam or not delivered at all, and locations may be wrong. Voice alerts may not hear your code phrase, and on the web they only work while SafeNg is open on screen. Please test SafeNg (for example with Test SOS) and don't rely on it as your only way to get help.</p>

<h2>3. Who can use SafeNg</h2>
<p>You must be 18 or over, or use SafeNg with the permission of a parent or guardian. You are responsible for the information you enter, and for keeping your phone and account secure.</p>

<h2>4. Your SOS contacts</h2>
<p>Only add people who have agreed to receive your safety alerts. Keep their details up to date. Don't add people to harass them or to send them unwanted messages.</p>

<h2>5. Fair use</h2>
<p>You agree not to:</p>
<ul>
  <li>raise false SOS alerts or send false crime reports on purpose. Test SOS is the way to try it out; it is limited to 2 tests every 72 hours</li>
  <li>use SafeNg to harass, threaten, stalk or track another person without their agreement</li>
  <li>upload anything illegal, or other people's private information without a lawful reason</li>
  <li>try to break, overload, reverse-engineer or get unauthorised access to SafeNg or other people's data</li>
</ul>
<p>We may suspend or close accounts that break these rules, and we may report serious misuse to the authorities.</p>

<h2>6. Helping people near you</h2>
<p>"Help people near me" is optional and free. If you join, you may be alerted to an SOS within 5 km. <b>Your own safety comes first</b>: don't confront anyone or put yourself in danger, and call the police or emergency services. Use what you see in an alert, including car photos, only to help the person in danger and the police. Sharing it, posting it online, or using it to find, follow or harass anyone is not allowed and may be reported to the authorities. Neither we nor helpers promise that anyone will come.</p>

<h2>6a. Crime reports</h2>
<p>Reports should be true to the best of your knowledge. We may review them, keep them, and pass them on to the police or other authorities. We don't promise that a report will be investigated or acted on.</p>

<h2>7. Plans and payments</h2>
<ul>
  <li><b>Free</b> costs nothing. <b>Silver</b> and <b>Gold</b> add features for a monthly price. The features and current prices are shown on the Plans screen in the app. If we change a price, the new price applies from your next payment.</li>
  <li>For now you pay by bank transfer using your payment code. Your plan starts when we record your payment and lasts one month (31 days). It does not renew by itself; pay again to continue.</li>
  <li>If something went wrong with a payment, email ${mail} with your payment code and we will sort it out. Because a plan starts as soon as it is recorded, payments are not normally refundable, but we will refund payments we recorded by mistake or that we couldn't apply.</li>
  <li>We may change prices or plan features. Changes won't affect a month you have already paid for.</li>
</ul>

<h2>8. Your content</h2>
<p>You keep ownership of the photos, recordings and reports you send. You allow us to store, process and share them as needed to run SafeNg and as described in our <a href="/privacy">privacy policy</a>.</p>

<h2>9. Our service</h2>
<p>We provide SafeNg "as is". We work to keep it running and accurate, but we don't promise that it will always be available, free of errors, or that information such as police station details or emergency numbers is complete or up to date. We may change, pause or stop features.</p>

<h2>10. Limit of liability</h2>
<p>As far as the law allows, Scitylana Limited is not liable for any loss or harm caused by an alert, message or location that was late, wrong or not delivered, by the actions or inaction of your contacts, the police or anyone else, or by your use of SafeNg. Where we are liable, our total liability is limited to the amount you paid us in the 3 months before the claim. Nothing in these terms limits liability that cannot be limited by law.</p>

<h2>11. Ending</h2>
<p>You can stop using SafeNg at any time and ask us to delete your data. We may suspend or end your access if you break these terms or if we have to stop the service.</p>

<h2>12. Changes to these terms</h2>
<p>We may update these terms. We will change the date at the top and, for important changes, tell you in the app. If you keep using SafeNg after a change, the new terms apply.</p>

<h2>13. Law</h2>
<p>These terms are governed by the laws of the Federal Republic of Nigeria. Disputes go to the courts of Nigeria, but please contact us first so we can try to sort it out.</p>

<h2>14. Contact</h2>
<p>Scitylana Limited · ${mail}</p>
</div>`;
  return layout('SafeNg terms of use', body, { index: true });
}
