import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Dimensions,
  Platform,
  Alert,
  Linking,
  AppState,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Ionicons } from '@expo/vector-icons';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';
import RevenueCatUI from 'react-native-purchases-ui';

const { width } = Dimensions.get('window');

// ========== THEME CONFIG ==========
const COLORS = {
  primary: '#1E3A5F',
  primaryDark: '#152B45',
  accent: '#FACC15',
  accentDark: '#EAB308',
  background: '#F1F5F9',
  white: '#FFFFFF',
  green: '#22C55E',
  greenDark: '#16A34A',
  red: '#EF4444',
  textDark: '#1E293B',
  textMuted: '#64748B',
  border: '#E2E8F0',
  cardYellow: '#FEF3C7',
  cardYellowBorder: '#FDE68A',
};

// ========== EXTERNAL LINKS ==========
const APPLE_EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_POLICY_URL = 'https://various-golf-5ef.notion.site/MJPE-Exam-App-Privacy-Policy-3144715154f580fd9be6c50bccaa517e';

// ========== REVENUECAT CONFIG ==========
const REVENUECAT_API_KEY = 'appl_qszGffWXgosgSiKUFaLnkRAILmI';
const ENTITLEMENT_ID = 'PA Notary Pro';

// ========== HELPERS ==========
const getDateStr = (d) => d.toISOString().split('T')[0];
const getToday = () => getDateStr(new Date());
const getWeekDays = () => {
  const now = new Date();
  const day = now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() - ((day + 6) % 7));
  const days = [];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    days.push({ label: labels[i], date: d.getDate(), dateStr: getDateStr(d), isToday: getDateStr(d) === getToday() });
  }
  return days;
};
const calcStreak = (studiedDays) => {
  if (!studiedDays || studiedDays.length === 0) return 0;
  const sorted = [...new Set(studiedDays)].sort().reverse();
  const today = getToday();
  const yesterday = getDateStr(new Date(Date.now() - 86400000));
  if (sorted[0] !== today && sorted[0] !== yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1]);
    const curr = new Date(sorted[i]);
    const diff = (prev - curr) / 86400000;
    if (diff === 1) streak++;
    else break;
  }
  return streak;
};
const shuffleArray = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Helper to get all question IDs from a topic (including all chapters)
const getTopicQuestionIds = (topic) => {
  if (!topic.chapters) return [];
  return topic.chapters.flatMap(chapter => chapter.questionIds || []);
};

// ========== TOPICS DATA (PA Notary Exam Topics) ==========
// NOTE: Topic order drives the UI. id 1 = the FREE topic users see first.
// Topic ids <= 4 get the "featured" (blue) card style on the Study screen.
const TOPICS = [
  {
    id: 1,
    title: "Appointments & Qualifications",
    icon: "person-add",
    isFree: true,
    chapters: [
      { id: 101, title: "Eligibility & Requirements", questionIds: [1, 2, 3, 43, 44, 79, 97, 98] },
      { id: 102, title: "Application & Education", questionIds: [4, 94, 95] },
      { id: 103, title: "Bond, Oath & Recording", questionIds: [5, 6, 7, 54, 74, 75, 77, 96] }
    ]
  },
  {
    id: 2,
    title: "Notarial Acts & Powers",
    icon: "document-text",
    isFree: false,
    chapters: [
      { id: 201, title: "Acknowledgments & Jurats", questionIds: [17, 22, 32, 56, 81] },
      { id: 202, title: "Certifying Copies & Signatures", questionIds: [34, 42, 57, 58, 66] },
      { id: 203, title: "Oaths & Other Acts", questionIds: [50, 65, 76] }
    ]
  },
  {
    id: 3,
    title: "Identification Standards",
    icon: "finger-print",
    isFree: false,
    chapters: [
      { id: 301, title: "Personal Appearance", questionIds: [14, 69, 70] },
      { id: 302, title: "Forms of Identification", questionIds: [16, 45, 84, 86] },
      { id: 303, title: "Personal Knowledge", questionIds: [35, 41] }
    ]
  },
  {
    id: 4,
    title: "Equipment & Journaling",
    icon: "library",
    isFree: false,
    chapters: [
      { id: 401, title: "The Official Stamp/Seal", questionIds: [12, 13, 26, 27, 28, 47, 62, 82, 102, 104] },
      { id: 402, title: "Journal Requirements", questionIds: [8, 18, 19, 24, 30, 37, 48, 51, 59, 78, 85] }
    ]
  },
  {
    id: 5,
    title: "Fees & Administrative Rules",
    icon: "cash",
    isFree: false,
    chapters: [
      { id: 501, title: "State-Mandated Fee Schedule", questionIds: [9, 10, 21, 36, 38, 60, 103] },
      { id: 502, title: "Changes in Status (Name/Addr)", questionIds: [25, 49, 88, 105] }
    ]
  },
  {
    id: 6,
    title: "Ethics & Prohibited Acts",
    icon: "alert-circle",
    isFree: false,
    chapters: [
      { id: 601, title: "Conflicts of Interest", questionIds: [15, 29, 45, 93] },
      { id: 602, title: "Unauthorized Practice of Law", questionIds: [11, 40, 67] },
      { id: 603, title: "Sanctions & Penalties", questionIds: [23, 31, 33, 52, 53, 55, 73, 80, 83, 87, 90, 91, 99, 101] }
    ]
  }
];
// ========== PURE RN PROGRESS COMPONENTS (no SVG) ==========

// Clean minimal progress circle - Apple Health style
function ProgressCircle({ percent, size = 84 }) {
  const p = Math.min(Math.max(percent, 0), 100);
  return (
    <View style={{ 
      width: size, 
      height: size, 
      borderRadius: size / 2, 
      backgroundColor: 'rgba(255,255,255,0.15)',
      justifyContent: 'center', 
      alignItems: 'center',
      borderWidth: 3,
      borderColor: p > 0 ? '#FACC15' : 'rgba(255,255,255,0.25)',
    }}>
      <Text style={{ fontSize: 22, fontFamily: 'Inter_700Bold', color: '#FFFFFF' }}>{p}%</Text>
    </View>
  );
}

// Semi-circle gauge arcs using per-side border coloring
function GaugeArcs({ outerPct, middlePct, innerPct }) {
  const renderArc = (arcWidth, arcHeight, dimColor, brightColor, pct) => {
    const borderW = 22;
    // 3 visible sides: left (0-33%), top (33-66%), right (66-100%)
    return (
      <View style={{
        position: 'absolute', bottom: 0, width: arcWidth, height: arcHeight, alignSelf: 'center',
        borderTopLeftRadius: arcWidth / 2, borderTopRightRadius: arcWidth / 2,
        borderWidth: borderW, borderBottomWidth: 0,
        borderLeftColor: pct > 0 ? brightColor : dimColor,
        borderTopColor: pct > 33 ? brightColor : dimColor,
        borderRightColor: pct > 66 ? brightColor : dimColor,
      }} />
    );
  };

  return (
    <View style={{ width: 240, height: 130, alignItems: 'center', justifyContent: 'flex-end' }}>
      {renderArc(240, 120, 'rgba(5,150,105,0.2)', 'rgba(5,150,105,0.85)', outerPct)}
      {renderArc(192, 96, 'rgba(250,204,21,0.2)', 'rgba(250,204,21,0.85)', middlePct)}
      {renderArc(144, 72, 'rgba(239,68,68,0.2)', 'rgba(239,68,68,0.85)', innerPct)}
    </View>
  );
}

// ========== PA NOTARY COMPLETE QUESTION BANK ==========
// PA Notary questions. Always use QUESTIONS.length when displaying
// counts so the UI stays correct as more questions are appended later.
const QUESTIONS = [
  { id: 1, q: "To be eligible for a notary commission in PA, an applicant must be at least how many years of age?", o: ["16", "18", "21", "25"], a: 1 },
  { id: 2, q: "A Pennsylvania notary commission is valid for a term of how many years?", o: ["2 years", "4 years", "6 years", "10 years"], a: 1 },
  { id: 3, q: "Which state department is responsible for commissioning notaries in Pennsylvania?", o: ["Department of Revenue", "Department of Transportation", "Department of State", "Department of Education"], a: 2 },
  { id: 4, q: "A notary public must complete how many hours of approved education within the 6 months preceding application?", o: ["1 hour", "3 hours", "6 hours", "10 hours"], a: 1 },
  { id: 5, q: "Within how many days of appointment must a notary take the oath of office and record their bond?", o: ["10 days", "30 days", "45 days", "60 days"], a: 2 },
  { id: 6, q: "What is the required amount for the notary surety bond in Pennsylvania?", o: ["$5,000", "$10,000", "$15,000", "$25,000"], a: 1 },
  { id: 7, q: "Where must the notary's bond and oath be recorded?", o: ["The State Capitol", "The Recorder of Deeds in the county of office", "The local police station", "The Governor's office"], a: 1 },
  { id: 8, q: "A notary public must maintain a 'custody and control' over their journal. What does this mean?", o: ["It must be kept at a bank", "Only the notary may have access to it", "It must be kept in the notary's car", "It must be filed with the state weekly"], a: 1 },
  { id: 9, q: "What is the maximum fee a notary can charge for an acknowledgment in PA?", o: ["$2", "$5", "$10", "As much as they want"], a: 1 },
  { id: 10, q: "Can a notary charge a clerical or administrative fee in addition to the notary fee?", o: ["No, it is illegal", "Yes, but it must be agreed upon in advance", "Only if the customer is a friend", "Yes, but only $1 extra"], a: 1 },
  { id: 11, q: "Which of the following is a prohibited act for a notary public?", o: ["Acting as an attorney unless licensed", "Notarizing for a spouse", "Charging $5 for a jurat", "Keeping a digital journal"], a: 0 },
  { id: 12, q: "What must be included on a notary's official stamp?", o: ["The notary's home address", "The words 'Notary Public'", "The notary's phone number", "A photo of the notary"], a: 1 },
  { id: 13, q: "If a notary's stamp is lost or stolen, how soon must they notify the Department of State?", o: ["Within 24 hours", "Within 10 days", "Within 30 days", "At the end of the year"], a: 1 },
  { id: 14, q: "A notary must witness the signature of the individual. This is known as:", o: ["Acknowledgment", "Personal appearance", "Jurats", "Verification"], a: 1 },
  { id: 15, q: "Can a notary public notarize a document if they have a direct financial interest in the transaction?", o: ["Yes, if it's over $100", "No, it is a conflict of interest", "Yes, if they tell the customer", "Only on weekends"], a: 1 },
  { id: 16, q: "Which of these is NOT a valid form of identification for a notarial act?", o: ["Current Driver's License", "Passport", "Expired Student ID", "Military ID"], a: 2 },
  { id: 17, q: "When performing an acknowledgment, what is the signer confirming?", o: ["That they read the document 10 times", "That the signature is theirs and was made voluntarily", "That they are paying the notary in cash", "That they are a resident of PA"], a: 1 },
  { id: 18, q: "A notary's journal must contain which of the following for each act?", o: ["The signer's hair color", "The fee charged", "The notary's social security number", "A copy of the document"], a: 1 },
  { id: 19, q: "What happens to the notary's journal if they resign or their commission expires?", o: ["They throw it away", "They must deliver it to the Recorder of Deeds within 30 days", "They give it to their boss", "They keep it forever"], a: 1 },
  { id: 20, q: "A notary public is a 'public official'. True or false?", o: ["True", "False"], a: 0 },
  { id: 21, q: "A notary may charge a fee for which of the following?", o: ["Administering an oath", "Giving legal advice", "Drafting a will", "Issuing a marriage license"], a: 0 },
  { id: 22, q: "What is the term for a notarial act in which a notary certifies that a signer appeared before them and made a statement under oath?", o: ["Acknowledgment", "Jurat (Verification on oath or affirmation)", "Certified Copy", "Signature Witnessing"], a: 1 },
  { id: 23, q: "Conviction of which type of crime may result in the denial of a notary commission?", o: ["Any traffic ticket", "A felony or a crime involving fraud or deceit", "A library fine", "Jaywalking"], a: 1 },
  { id: 24, q: "If a notary uses an electronic journal, they must also maintain a backup. True or false?", o: ["True", "False"], a: 0 },
  { id: 25, q: "A notary must notify the Department of State of a change in office address within how many days?", o: ["10 days", "30 days", "60 days", "90 days"], a: 1 },
  { id: 26, q: "The official stamp must be what color ink?", o: ["Red", "Green", "Black", "Any color"], a: 2 },
  { id: 27, q: "A notary's stamp must be able to be reproduced clearly under a black and white copier. True or false?", o: ["True", "False"], a: 0 },
  { id: 28, q: "Who provides the notary seal/stamp to the notary?", o: ["The Department of State", "The local Governor", "A private vendor", "The Recorder of Deeds"], a: 2 },
  { id: 29, q: "Can a notary public notarize their own signature?", o: ["Yes, if they are honest", "No, it is strictly prohibited", "Only if it is a personal letter", "Only on Tuesdays"], a: 1 },
  { id: 30, q: "Which of the following is required in a journal entry for a notarial act?", o: ["Date and time of the act", "Signer's birthdate", "Signer's Social Security Number", "Total pages in document"], a: 0 },
  { id: 31, q: "A notary can be fined up to how much for a violation of the Revised Uniform Law on Notarial Acts (RULONA)?", o: ["$100", "$500", "$1,000", "$5,000"], a: 2 },
  { id: 32, q: "For a verification on oath or affirmation, the signer must:", o: ["Sign in the notary's presence", "Sign before meeting the notary", "Just call the notary", "Send a text message"], a: 0 },
  { id: 33, q: "What must a notary do if they are asked to notarize a document in a language they do not understand?", o: ["Refuse the act", "Proceed if the signer says it's fine", "Ensure the notarial certificate is in a language the notary understands", "Use Google Translate and sign"], a: 2 },
  { id: 34, q: "A notary public can certify a copy of a birth certificate. True or false?", o: ["True", "False"], a: 1 },
  { id: 35, q: "When identifying a signer by 'personal knowledge', how long should the notary have known them?", o: ["1 day", "1 week", "A period of time sufficient to be sure of identity", "Exactly 5 years"], a: 2 },
  { id: 36, q: "What is the maximum fee for a certified copy?", o: ["$2", "$5", "$10", "$20"], a: 1 },
  { id: 37, q: "A notary must notify the Department of State of a lost journal within:", o: ["24 hours", "10 days", "30 days", "60 days"], a: 1 },
  { id: 38, q: "Is the notary fee taxable income?", o: ["No, never", "Yes", "Only if it's over $1,000", "Only for corporate notaries"], a: 1 },
  { id: 39, q: "A notary commission is statewide. True or false?", o: ["True", "False"], a: 0 },
  { id: 40, q: "May a notary public assist a person in drafting a legal document?", o: ["Yes, for an extra fee", "No, that is the unauthorized practice of law", "Only if the notary is a paralegal", "Only for family members"], a: 1 },
  { id: 41, q: "Which of these is a duty of the notary?", o: ["Verifying the truth of the document content", "Determining the signer's identity", "Acting as a witness for a crime", "Legalizing an illegal document"], a: 1 },
  { id: 42, q: "If a signer is physically unable to sign, can someone else sign for them?", o: ["No", "Yes, in the presence of the notary and with the signer's direction", "Only with a court order", "Only if they have a power of attorney"], a: 1 },
  { id: 43, q: "A notary must be a citizen of the United States. True or false?", o: ["True", "False (must be a citizen or permanent resident)", "False (anyone can apply)", "True, only if they were born in PA"], a: 1 },
  { id: 44, q: "What is the minimum level of education required to be a notary in PA?", o: ["Middle school", "High school or equivalent", "Bachelor's degree", "Law degree"], a: 1 },
  { id: 45, q: "Can a notary notarize a document for their employer?", o: ["No", "Yes, if the notary is not a party to the transaction", "Only if they get a bonus", "Only if the employer is a relative"], a: 1 },
  { id: 46, q: "The 'venue' on a notarial certificate refers to:", o: ["The notary's home address", "The location where the notarization takes place", "The signer's destination", "The court house name"], a: 1 },
  { id: 47, q: "A notary public must use a rubber stamp seal. True or false?", o: ["True", "False (can be digital for e-notary)", "False (must be a metal embosser)", "True, only in black ink"], a: 1 },
  { id: 48, q: "A notary's journal is the property of:", o: ["The Notary Public", "The Notary's Employer", "The Department of State", "The Recorder of Deeds"], a: 0 },
  { id: 49, q: "A notary must notify the Department of State of a change in name within:", o: ["10 days", "30 days", "60 days", "90 days"], a: 1 },
  { id: 50, q: "What does it mean to 'notarize' a signature?", o: ["To guarantee the document is legal", "To certify the identity of the signer", "To make the document a law", "To record it at the bank"], a: 1 },
  { id: 51, q: "How long must a notary keep their journal after the last entry?", o: ["1 year", "5 years", "10 years", "Forever"], a: 2 },
  { id: 52, q: "The Department of State may impose a civil penalty of up to how much per violation?", o: ["$500", "$1,000", "$2,500", "$5,000"], a: 1 },
  { id: 53, q: "A notary may not notarize a document if the signer appears mentally incapable. True or false?", o: ["True", "False"], a: 0 },
  { id: 54, q: "A notary public's bond is for the protection of:", o: ["The Notary", "The Public", "The Notary's Employer", "The State"], a: 1 },
  { id: 55, q: "Impersonating a notary public is a:", o: ["Misdemeanor", "Felony", "Summary offense", "Legal if you are helpful"], a: 0 },
  { id: 56, q: "An 'affirmation' is equivalent to an 'oath'. True or false?", o: ["True", "False"], a: 0 },
  { id: 57, q: "A notary may certify a copy of a passport. True or false?", o: ["True", "False"], a: 0 },
  { id: 58, q: "The certificate of a notarial act must be signed by:", o: ["The Signer only", "The Notary only", "Both the Signer and the Notary", "The Notary and two witnesses"], a: 1 },
  { id: 59, q: "A notary must provide a copy of a journal entry if requested by:", o: ["Anyone who asks", "Any party to the transaction", "Only a judge", "The notary's spouse"], a: 1 },
  { id: 60, q: "Is a notary required to charge a fee?", o: ["Yes", "No", "Only for businesses", "Only on holidays"], a: 1 },
  { id: 61, q: "A notary may use a signature stamp instead of a handwritten signature. True or false?", o: ["True", "False"], a: 1 },
  { id: 62, q: "A notary's seal must be kept:", o: ["In the notary's desk drawer (unlocked)", "In a secure, locked area under the notary's control", "At the Department of State", "At the local police station"], a: 1 },
  { id: 63, q: "A notary must be able to read and write in:", o: ["English", "Spanish", "English and German", "Any language"], a: 0 },
  { id: 64, q: "A notary can notarize a document that is already signed. True or false?", o: ["True, for an acknowledgment", "False, never", "True, for a jurat", "Only if the signer is a friend"], a: 0 },
  { id: 65, q: "What is the fee for an oath or affirmation (without a signature)?", o: ["$2", "$5", "$10", "$0"], a: 1 },
  { id: 66, q: "What is the fee for a witness or attestation of a signature?", o: ["$2", "$5", "$10", "$1"], a: 1 },
  { id: 67, q: "A notary public is prohibited from using the term 'notario publico'. True or false?", o: ["True", "False"], a: 0 },
  { id: 68, q: "An electronic notary must use a 'digital signature' that is:", o: ["A scanned image of their handwriting", "Tamper-evident", "Password protected by the boss", "Shared with other notaries"], a: 1 },
  { id: 69, q: "A notary may perform a notarization for a person who is not physically present via video. True or false?", o: ["True (under Remote Online Notarization rules)", "False, never", "Only for family", "Only for the military"], a: 0 },
  { id: 70, q: "In a Remote Online Notarization, the notary must be located in:", o: ["Anywhere in the world", "Pennsylvania", "Washington D.C.", "The signer's house"], a: 1 },
  { id: 71, q: "A notary must keep an audio-visual recording of each remote notarization for:", o: ["1 year", "5 years", "10 years", "Forever"], a: 2 },
  { id: 72, q: "Who can authorize a notary to perform electronic notarizations?", o: ["The notary themselves", "The Department of State", "The local bank", "The employer"], a: 1 },
  { id: 73, q: "A notary must notify the Department of State if they are convicted of a crime within:", o: ["24 hours", "30 days", "60 days", "90 days"], a: 1 },
  { id: 74, q: "The bond must be issued by an insurance company authorized to do business in PA. True or false?", o: ["True", "False"], a: 0 },
  { id: 75, q: "The bond is a contract between the notary and:", o: ["The Department of State", "The Surety Company", "The Signer", "The Bank"], a: 1 },
  { id: 76, q: "The notary fee for a protest is:", o: ["$1", "$3", "$5", "$10"], a: 1 },
  { id: 77, q: "The Department of State may suspend a notary's commission for failing to pay the application fee. True or false?", o: ["True", "False"], a: 0 },
  { id: 78, q: "If a notary's journal is full, they must:", o: ["Burn it", "Start a new one and keep the old one safely", "Send the old one to the Governor", "Give the old one to the client"], a: 1 },
  { id: 79, q: "A notary public must be a resident of Pennsylvania OR:", o: ["A resident of any other state", "Have a place of employment or practice in PA", "Be a student in PA", "Have a vacation home in PA"], a: 1 },
  { id: 80, q: "A notary public may be required to attend a hearing regarding their commission. True or false?", o: ["True", "False"], a: 0 },
  { id: 81, q: "An 'Acknowledgment' can be done in an individual capacity or a:", o: ["Secret capacity", "Representative capacity", "Unknown capacity", "False capacity"], a: 1 },
  { id: 82, q: "Which of the following must be on the notary's stamp?", o: ["The notary's commission number", "The notary's home phone", "The notary's email", "The notary's favorite color"], a: 0 },
  { id: 83, q: "The Department of State can revoke a commission for 'dishonesty'. True or false?", o: ["True", "False"], a: 0 },
  { id: 84, q: "A notary must check that a signer is not under duress. True or false?", o: ["True", "False"], a: 0 },
  { id: 85, q: "What is the primary purpose of the notary's journal?", o: ["To track income", "To provide evidence of the notarial act", "To practice penmanship", "To collect signatures for fun"], a: 1 },
  { id: 86, q: "Does a notary have to identify a witness in the same way as a signer?", o: ["No", "Yes", "Only if the witness is young", "Only for real estate"], a: 1 },
  { id: 87, q: "A notary public may not notarize a blank or incomplete document. True or false?", o: ["True", "False"], a: 0 },
  { id: 88, q: "A notary must notify the Department of State of a change in employment within:", o: ["10 days", "30 days", "60 days", "90 days"], a: 1 },
  { id: 90, q: "If a notary commission is revoked, they can reapply after how long?", o: ["1 year", "Never", "Whenever they want", "Determined by the Department of State"], a: 3 },
  { id: 91, q: "Can a notary be sued for a mistake in a notarization?", o: ["No, they are immune", "Yes, they can be held liable for damages", "Only if it is a criminal mistake", "Only if the signer is a lawyer"], a: 1 },
  { id: 92, q: "A notary must keep their stamp in a safe place. True or false?", o: ["True", "False"], a: 0 },
  { id: 93, q: "Can a notary public notarize a document for their child?", o: ["Yes, if they are not a party to the document", "No, never", "Only if the child is over 18", "Only for school documents"], a: 0 },
  { id: 94, q: "The notary application fee is:", o: ["$20", "$42", "$100", "$150"], a: 1 },
  { id: 95, q: "A notary must be able to read the notarial certificate. True or false?", o: ["True", "False"], a: 0 },
  { id: 96, q: "A notary's signature must match the signature on file with the state. True or false?", o: ["True", "False"], a: 0 },
  { id: 97, q: "If a notary is a member of the General Assembly, can they be a notary?", o: ["No", "Yes", "Only if they are a Senator", "Only in their district"], a: 1 },
  { id: 98, q: "The Department of State maintains a public database of all notaries. True or false?", o: ["True", "False"], a: 0 },
  { id: 99, q: "A notary cannot refuse to perform a notarial act for any reason. True or false?", o: ["True", "False (they can refuse if identity is not proven or act is illegal)", "False (they only work for friends)", "True, they must always say yes"], a: 1 },
  { id: 100, q: "A notary public must provide their commission number upon request. True or false?", o: ["True", "False"], a: 0 },
  { id: 101, q: "What is the penalty for a notary who fails to register their signature correctly?", o: ["A $50 fine", "Suspension or revocation of commission", "Community service", "No penalty"], a: 1 },
  { id: 102, q: "The official stamp must have a border that is what shape?", o: ["Circle", "Square", "Plain border", "No border required"], a: 2 },
  { id: 103, q: "Can a notary charge more than the state-mandated fee for a signature?", o: ["Yes, up to $50", "No, for the notarial act itself", "Only for mobile services", "Only if the document is long"], a: 1 },
  { id: 104, q: "Is a notary required to use an embosser in PA?", o: ["Yes, by law", "No, it is optional in addition to the stamp", "Only for deeds", "Only for out-of-state docs"], a: 1 },
  { id: 105, q: "If a notary's name changes, they must notify the Department of State within how many days?", o: ["10 days", "15 days", "30 days", "60 days"], a: 2 }
];


export default function App() {
  const [currentScreen, setCurrentScreen] = useState('study');
  const [masteryScore, setMasteryScore] = useState(0);
  const [dailyStreak, setDailyStreak] = useState(0);
  const [longestStreak, setLongestStreak] = useState(0);
  const [totalTests, setTotalTests] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [answeredQuestions, setAnsweredQuestions] = useState(0);
  const [studiedDays, setStudiedDays] = useState([]);
  const [freeTestUsed, setFreeTestUsed] = useState(false);
  const [lastFreeTestResults, setLastFreeTestResults] = useState(null);
  const [todayQuestionTimestamp, setTodayQuestionTimestamp] = useState(null);
  const [missedIds, setMissedIds] = useState([]);
  // masteredIds = unique question IDs the user has answered correctly at least once.
  // This is the source of truth for the PA Notary Readiness % (mastered / total * 100).
  const [masteredIds, setMasteredIds] = useState([]);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizResults, setQuizResults] = useState(null);
  const [isPro, setIsPro] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [topicProgress, setTopicProgress] = useState({});

  let [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  // Determine pro status from RevenueCat customer info.
  // Exact-match on ENTITLEMENT_ID first, then a normalized fuzzy match (spaces/case),
  // then a last-resort "any active entitlement" fallback so a dashboard mismatch
  // never locks a paying user out of their purchase.
  const deriveIsProFromCustomerInfo = (info) => {
    if (!info || !info.entitlements || !info.entitlements.active) return false;
    const active = info.entitlements.active;
    if (active[ENTITLEMENT_ID]) return true;
    const keys = Object.keys(active);
    if (keys.length === 0) return false;
    const target = ENTITLEMENT_ID.toLowerCase().replace(/[\s_-]/g, '');
    const fuzzyMatch = keys.some((k) => k.toLowerCase().replace(/[\s_-]/g, '') === target);
    if (fuzzyMatch) return true;
    return keys.length > 0;
  };

  const persistIsPro = async (value) => {
    try {
      await AsyncStorage.setItem('@is_pro', value ? '1' : '0');
    } catch (e) {
      console.log('[RevenueCat] Failed to persist isPro:', e);
    }
  };

  const applyIsPro = (value) => {
    setIsPro(value);
    persistIsPro(value);
  };

  useEffect(() => {
    const hydrateAndInit = async () => {
      try {
        const cached = await AsyncStorage.getItem('@is_pro');
        if (cached === '1') {
          setIsPro(true);
        }
      } catch (e) {
        console.log('[RevenueCat] Cache hydrate error:', e);
      }

      try {
        Purchases.setLogLevel(LOG_LEVEL.DEBUG);
        await Purchases.configure({ apiKey: REVENUECAT_API_KEY });
        console.log('[RevenueCat] Initialized successfully');

        Purchases.addCustomerInfoUpdateListener((info) => {
          const active = Object.keys(info?.entitlements?.active || {});
          console.log('[RevenueCat] Customer info updated. Active:', active);
          const isActive = deriveIsProFromCustomerInfo(info);
          console.log('[RevenueCat] isPro after update:', isActive);
          applyIsPro(isActive);
        });

        await checkEntitlement();
      } catch (e) {
        console.log('[RevenueCat] Init error:', e);
      }
    };

    hydrateAndInit();
    loadUserData();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkEntitlement().catch((e) => console.log('[RevenueCat] Foreground check failed:', e));
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const checkEntitlement = async (showDebugAlert = false) => {
    try {
      const customerInfo = await Purchases.getCustomerInfo();
      const activeEntitlements = Object.keys(customerInfo?.entitlements?.active || {});
      console.log('[RevenueCat] Active entitlements:', activeEntitlements);
      const isActive = deriveIsProFromCustomerInfo(customerInfo);
      applyIsPro(isActive);
      console.log('[RevenueCat] Entitlement check - looking for:', ENTITLEMENT_ID);
      console.log('[RevenueCat] Entitlement check result:', isActive ? 'PRO' : 'FREE');

      if (showDebugAlert) {
        Alert.alert(
          'Entitlement Debug',
          `Looking for: "${ENTITLEMENT_ID}"\n\nActive entitlements: ${activeEntitlements.length > 0 ? activeEntitlements.join(', ') : 'NONE'}\n\nisPro: ${isActive}`
        );
      }

      return isActive;
    } catch (e) {
      console.log('[RevenueCat] Entitlement check error:', e);
      if (showDebugAlert) {
        Alert.alert('Error', `Entitlement check failed: ${e.message}`);
      }
      return false;
    }
  };

  // useCallback keeps the ref stable so effects that depend on it (like the
  // auto-paywall timer in TopicDetailScreen) aren't reset on every App re-render.
  const showPaywall = useCallback(async () => {
    try {
      const paywallResult = await RevenueCatUI.presentPaywall();
      console.log('[RevenueCat] Paywall result:', paywallResult);

      let nowPro = await checkEntitlement();
      if (!nowPro) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        nowPro = await checkEntitlement();
      }
      console.log('[RevenueCat] After paywall close, isPro:', nowPro);
      if (nowPro) {
        Alert.alert('Welcome!', 'You now have full access to all questions and features!');
      }
    } catch (e) {
      console.log('[RevenueCat] Paywall error:', e);
    }
  }, []);

  const restorePurchases = async () => {
    try {
      const info = await Purchases.restorePurchases();
      const isActive = deriveIsProFromCustomerInfo(info);
      applyIsPro(isActive);
      Alert.alert(
        isActive ? 'Restored!' : 'No Purchases Found',
        isActive
          ? 'Your subscription has been restored. Enjoy full access!'
          : 'We could not find an active subscription on this Apple ID.'
      );
      return isActive;
    } catch (e) {
      console.log('[RevenueCat] Restore error:', e);
      Alert.alert('Restore Failed', e.message || 'Unable to restore purchases.');
      return false;
    }
  };

  const loadUserData = async () => {
    try {
      const data = await AsyncStorage.getItem('@user_progress');
      if (data) {
        const p = JSON.parse(data);
        setMasteryScore(p.masteryScore || 0);
        setDailyStreak(p.dailyStreak || 0);
        setLongestStreak(p.longestStreak || 0);
        setTotalTests(p.totalTests || 0);
        setCorrectAnswers(p.correctAnswers || 0);
        setAnsweredQuestions(p.answeredQuestions || 0);
        setStudiedDays(p.studiedDays || []);
        setFreeTestUsed(p.freeTestUsed || false);
        if (p.lastFreeTestCorrect != null && p.lastFreeTestTotal != null) {
          setLastFreeTestResults({ correct: p.lastFreeTestCorrect, total: p.lastFreeTestTotal });
        }
        setTodayQuestionTimestamp(p.todayQuestionTimestamp || null);
        setMissedIds(p.missedIds || []);
        setMasteredIds(p.masteredIds || []);
        setTopicProgress(p.topicProgress || {});
      }
    } catch (e) { console.log('Load error:', e); }
  };

  const saveData = async (updates) => {
    try {
      const raw = await AsyncStorage.getItem('@user_progress');
      const current = raw ? JSON.parse(raw) : {};
      const merged = { ...current, ...updates };
      await AsyncStorage.setItem('@user_progress', JSON.stringify(merged));
    } catch (e) { console.log('Save error:', e); }
  };

  const markStudied = async () => {
    const today = getToday();
    const newDays = studiedDays.includes(today) ? studiedDays : [...studiedDays, today];
    const streak = calcStreak(newDays);
    const longest = Math.max(longestStreak, streak);
    setStudiedDays(newDays);
    setDailyStreak(streak);
    setLongestStreak(longest);
    await saveData({ studiedDays: newDays, dailyStreak: streak, longestStreak: longest });
  };

  const startTodayQuestion = async () => {
    // Check if 24 hours have passed since last answer
    if (todayQuestionTimestamp) {
      const timeSinceAnswer = Date.now() - todayQuestionTimestamp;
      const twentyFourHours = 24 * 60 * 60 * 1000;
      if (timeSinceAnswer < twentyFourHours) {
        const hoursLeft = Math.ceil((twentyFourHours - timeSinceAnswer) / (60 * 60 * 1000));
        Alert.alert('Come Back Later', `Your next free question unlocks in ${hoursLeft} hour${hoursLeft !== 1 ? 's' : ''}. Unlock premium for unlimited access!`, [
          { text: 'OK', style: 'cancel' },
          { text: 'Unlock All', onPress: showPaywall },
        ]);
        return;
      }
    }
    const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    const qIndex = dayOfYear % QUESTIONS.length;
    setQuizQuestions([QUESTIONS[qIndex]]);
    setQuizTitle("Today's");
    setCurrentScreen('quiz');
  };

  const startFreeTest = async () => {
    // If they already took the free test AND we have their results saved, show results
    if (freeTestUsed && lastFreeTestResults) {
      setQuizResults(lastFreeTestResults);
      setCurrentScreen('results');
      return;
    }
    // Otherwise let them take (or retake) the test - handles stale data migration
    const picked = shuffleArray(QUESTIONS).slice(0, 5);
    setQuizQuestions(picked);
    setQuizTitle('Free Test');
    setCurrentScreen('quiz');
  };

  const startQuickExam = () => {
    const picked = shuffleArray(QUESTIONS).slice(0, 10);
    setQuizQuestions(picked);
    setQuizTitle('Quick Exam');
    setCurrentScreen('quiz');
  };

  const startRandomSetExam = () => {
    // Random 90-question set (mirrors the actual PA Notary exam length)
    const picked = shuffleArray(QUESTIONS).slice(0, 90);
    setQuizQuestions(picked);
    setQuizTitle('Random Set Exam');
    setCurrentScreen('quiz');
  };

  const startMissedQuestions = () => {
    if (missedIds.length === 0) {
      Alert.alert('No Missed Questions', 'You haven\'t missed any questions yet. Keep practicing!');
      return;
    }
    const missedQuestions = QUESTIONS.filter(q => missedIds.includes(q.id));
    setQuizQuestions(shuffleArray(missedQuestions));
    setQuizTitle('Missed Questions');
    setCurrentScreen('quiz');
  };

  const openTopicDetail = (topic) => {
    setSelectedTopic(topic);
    setCurrentScreen('topicDetail');
  };

  const startTopicExam = (topic) => {
    const questionIds = getTopicQuestionIds(topic);
    const topicQuestions = QUESTIONS.filter((q) => questionIds.includes(q.id));
    setQuizQuestions(shuffleArray(topicQuestions));
    setQuizTitle(topic.title);
    setCurrentScreen('quiz');
  };

  const startChapterExam = (topic, chapter) => {
    const ids = chapter?.questionIds || [];
    const chapterQuestions = QUESTIONS.filter((q) => ids.includes(q.id));
    if (chapterQuestions.length === 0) return;
    setQuizQuestions(shuffleArray(chapterQuestions));
    setQuizTitle(`${topic.title} – ${chapter.title}`);
    setCurrentScreen('quiz');
  };

  const finishQuiz = async (correct, total, missed, answeredCorrectlyIds = []) => {
    await markStudied();
    const newCorrect = correctAnswers + correct;
    const newAnswered = answeredQuestions + total;
    const newTests = totalTests + (total > 1 ? 1 : 0);
    // Add newly correct IDs to the mastered set (dedupe on union).
    const newMasteredIds = Array.from(new Set([...masteredIds, ...answeredCorrectlyIds]));
    // PA Notary Readiness = % of the full question bank the user has mastered at least once.
    const newMastery = Math.round((newMasteredIds.length / QUESTIONS.length) * 100);
    // Remove any questions from missed that were just answered correctly, then add new misses.
    const afterRemovingCorrect = missedIds.filter((id) => !answeredCorrectlyIds.includes(id));
    const newMissed = [...new Set([...afterRemovingCorrect, ...missed])];
    setCorrectAnswers(newCorrect);
    setAnsweredQuestions(newAnswered);
    setTotalTests(newTests);
    setMasteryScore(newMastery);
    setMissedIds(newMissed);
    setMasteredIds(newMasteredIds);
    const updates = {
      correctAnswers: newCorrect,
      answeredQuestions: newAnswered,
      totalTests: newTests,
      masteryScore: newMastery,
      missedIds: newMissed,
      masteredIds: newMasteredIds,
    };
    
    // Track topic progress only if this was a full topic exam run (not a bail-out).
    const matchedTopic = TOPICS.find((t) => t.title === quizTitle);
    if (matchedTopic) {
      const topicTotal = getTopicQuestionIds(matchedTopic).length;
      const fullyCompleted = total >= topicTotal;
      if (fullyCompleted) {
        const newTopicProgress = {
          ...topicProgress,
          [matchedTopic.id]: {
            completed: true,
            correct,
            total,
            percentage: Math.round((correct / total) * 100),
            missedIds: missed,
          },
        };
        setTopicProgress(newTopicProgress);
        updates.topicProgress = newTopicProgress;
      }
    }
    
    const isPartial = total < quizQuestions.length;
    if (quizTitle === "Today's" && !isPartial) {
      const timestamp = Date.now();
      setTodayQuestionTimestamp(timestamp);
      updates.todayQuestionTimestamp = timestamp;
    }
    if (quizTitle === 'Free Test' && !isPartial) {
      setFreeTestUsed(true);
      setLastFreeTestResults({ correct, total });
      updates.freeTestUsed = true;
      updates.lastFreeTestCorrect = correct;
      updates.lastFreeTestTotal = total;
    }
    await saveData(updates);
    if (quizTitle === 'Free Test' && !isPartial) {
      setQuizResults({ correct, total });
      setCurrentScreen('results');
    } else {
      setCurrentScreen('study');
    }
  };

  const goHome = () => { setCurrentScreen('study'); setQuizResults(null); };

  if (!fontsLoaded) {
    return (<View style={styles.loadingContainer}><Text>Loading...</Text></View>);
  }

  const showTabs = currentScreen === 'study' || currentScreen === 'stats' || currentScreen === 'settings';

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} translucent={false} />
      <View style={styles.container}>
        {currentScreen === 'study' && (
          <StudyScreen
            masteryScore={masteryScore}
            correctAnswers={correctAnswers}
            masteredIds={masteredIds}
            dailyStreak={dailyStreak}
            studiedDays={studiedDays}
            missedIds={missedIds}
            isPro={isPro}
            topicProgress={topicProgress}
            todayQuestionTimestamp={todayQuestionTimestamp}
            onTodayQuestion={startTodayQuestion}
            onFreeTest={startFreeTest}
            onQuickExam={() => startQuickExam()}
            onRandomSetExam={() => startRandomSetExam()}
            onMissedQuestions={() => startMissedQuestions()}
            onTopicSelect={openTopicDetail}
            onSettings={() => setCurrentScreen('settings')}
            onPaywall={showPaywall}
            onDebugEntitlement={() => checkEntitlement(true)}
          />
        )}
        {currentScreen === 'stats' && (
          <StatsScreen
            masteryScore={masteryScore}
            masteredIds={masteredIds}
            totalTests={totalTests}
            correctAnswers={correctAnswers}
            answeredQuestions={answeredQuestions}
            dailyStreak={dailyStreak}
            longestStreak={longestStreak}
            isPro={isPro}
            onPaywall={showPaywall}
          />
        )}
        {currentScreen === 'quiz' && (
          <QuizScreen
            questions={quizQuestions}
            title={quizTitle}
            onFinish={finishQuiz}
            onBack={goHome}
          />
        )}
        {currentScreen === 'results' && (
          <ResultsScreen results={quizResults} onHome={goHome} onPaywall={showPaywall} />
        )}
        {currentScreen === 'settings' && (
          <SettingsScreen
            onBack={() => setCurrentScreen('study')}
            onPaywall={showPaywall}
            onRestore={restorePurchases}
            onDebugEntitlement={() => checkEntitlement(true)}
            isPro={isPro}
          />
        )}
        {currentScreen === 'topicDetail' && selectedTopic && (
          <TopicDetailScreen
            topic={selectedTopic}
            topicProgress={topicProgress}
            masteredIds={masteredIds}
            isPro={isPro}
            onBack={() => setCurrentScreen('study')}
            onStartExam={() => startTopicExam(selectedTopic)}
            onStartChapter={(chapter) => startChapterExam(selectedTopic, chapter)}
            onPaywall={showPaywall}
          />
        )}

        {showTabs && (
          <View style={styles.tabBar}>
            <TouchableOpacity style={styles.tab} onPress={() => setCurrentScreen('study')}>
              <Ionicons name={currentScreen === 'study' || currentScreen === 'settings' ? 'book' : 'book-outline'} size={24} color={currentScreen === 'study' || currentScreen === 'settings' ? COLORS.primary : COLORS.textMuted} />
              <Text style={[styles.tabLabel, (currentScreen === 'study' || currentScreen === 'settings') && styles.tabLabelActive]}>PA Notary</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.tab} onPress={() => setCurrentScreen('stats')}>
              <Ionicons name={currentScreen === 'stats' ? 'stats-chart' : 'stats-chart-outline'} size={24} color={currentScreen === 'stats' ? COLORS.primary : COLORS.textMuted} />
              <Text style={[styles.tabLabel, currentScreen === 'stats' && styles.tabLabelActive]}>Stats</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}

// ========== COUNTDOWN TIMER COMPONENT ==========
function CountdownTimer({ answeredTimestamp }) {
  const [timeLeft, setTimeLeft] = useState('');
  const [isExpired, setIsExpired] = useState(false);
  
  useEffect(() => {
    if (!answeredTimestamp) {
      setIsExpired(true);
      return;
    }
    
    const calculateTimeLeft = () => {
      const twentyFourHours = 24 * 60 * 60 * 1000;
      const unlockTime = answeredTimestamp + twentyFourHours;
      const diff = unlockTime - Date.now();
      
      if (diff <= 0) {
        setIsExpired(true);
        return '00:00:00';
      }
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };
    
    setTimeLeft(calculateTimeLeft());
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);
    
    return () => clearInterval(timer);
  }, [answeredTimestamp]);
  
  if (isExpired) return null;
  
  return (
    <View style={styles.countdownPill}>
      <Ionicons name="alarm-outline" size={14} color={COLORS.primary} />
      <Text style={styles.countdownPillText}>{timeLeft}</Text>
    </View>
  );
}

// ========== STUDY SCREEN ==========
function StudyScreen({ masteryScore, correctAnswers, masteredIds, dailyStreak, studiedDays, missedIds, isPro, topicProgress, todayQuestionTimestamp, onTodayQuestion, onFreeTest, onQuickExam, onRandomSetExam, onMissedQuestions, onSettings, onPaywall, onDebugEntitlement, onTopicSelect }) {
  const weekDays = getWeekDays();
  // PA Notary Readiness = % of the full question bank the user has answered correctly at least once.
  // Only counts unique mastered IDs so repeat-correct attempts don't inflate the score.
  const masteredCount = masteredIds?.length || 0;
  const readinessPercent = Math.round((masteredCount / QUESTIONS.length) * 100);
  const missedCount = missedIds?.length || 0;

  // Free-topic completion upsell: when a non-Pro user has mastered every question
  // in Topic 1 (the free topic) we pitch Federal Pharmacy Law specifically. This
  // is the single highest-intent moment in the free experience and the best spot
  // to ask for the sale, so it gets its own dedicated card above the readiness.
  const freeTopic = TOPICS.find((t) => t.isFree);
  const freeTopicIds = freeTopic ? getTopicQuestionIds(freeTopic) : [];
  const masteredSetForUpsell = new Set(masteredIds || []);
  const freeTopicComplete = freeTopicIds.length > 0 && freeTopicIds.every((id) => masteredSetForUpsell.has(id));
  const remainingLockedQs = QUESTIONS.length - freeTopicIds.length;
  const showFreeTopicCompleteUpsell = !isPro && freeTopicComplete;

  // Check if 24 hours have passed since answering
  const isOnCooldown = todayQuestionTimestamp && (Date.now() - todayQuestionTimestamp) < (24 * 60 * 60 * 1000);

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.headerSafeArea} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.headerTitle}>Study</Text>
            <TouchableOpacity 
              style={styles.settingsBtn} 
              onPress={onSettings}
              // onLongPress={onDebugEntitlement} // Debug: uncomment to check entitlements
            >
              <Ionicons name="options-outline" size={24} color={COLORS.white} />
            </TouchableOpacity>
          </View>

          <Text style={styles.streakText}> {dailyStreak} days streak</Text>

          <View style={styles.calendarRow}>
            {weekDays.map((day) => {
              const wasStudied = studiedDays.includes(day.dateStr);
              return (
                <View key={day.dateStr} style={styles.calendarDay}>
                  <Text style={styles.calendarDayText}>{day.label}</Text>
                  <View style={[styles.calendarDateCircle, day.isToday && styles.calendarDateCircleActive]}>
                    <Text style={[styles.calendarDateText, day.isToday && styles.calendarDateTextActive]}>{day.date}</Text>
                  </View>
                  {wasStudied && <View style={styles.studiedDot} />}
                </View>
              );
            })}
          </View>

          <View style={styles.actionButtons}>
            {!isPro && (
              <TouchableOpacity style={styles.unlockBtn} onPress={onPaywall}>
                <View style={styles.unlockBtnContent}>
                  <Text style={styles.unlockBtnText}>Unlock all</Text>
                  <View style={styles.unlockIconBadge}>
                    <Ionicons name="lock-open" size={20} color={COLORS.textDark} />
                  </View>
                </View>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.freeTestBtn, isPro && { flex: 1 }]} onPress={onFreeTest}>
              <Text style={styles.freeTestBtnText}>{isPro ? 'Take a test' : 'Take a free test'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Study by Topic Section */}
        <Text style={[styles.sectionTitle, { marginTop: 20, marginBottom: 12 }]}>All Topics</Text>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={{ paddingRight: 16 }}
          style={{ marginHorizontal: -16, paddingLeft: 16 }}
        >
          {TOPICS.map((topic) => {
            const isLocked = !topic.isFree && !isPro;
            const isCompleted = topicProgress?.[topic.id]?.completed || false;
            // Pro users never see a lock icon. For non-pro users, topics past position 4 show a lock.
            const showLockIcon = isLocked && topic.id > 4;
            // Pro users see every topic with the highlighted "featured" style; non-pro users only the first 4.
            const isHighlighted = isPro || topic.id <= 4;
            const questionIds = getTopicQuestionIds(topic);
            return (
              <TouchableOpacity
                key={topic.id}
                style={[styles.topicCard, isHighlighted && styles.topicCardFree]}
                onPress={() => onTopicSelect(topic)}
                activeOpacity={0.8}
              >
                <View style={styles.topicCardHeader}>
                  <View style={[styles.topicIconCircle, isHighlighted && styles.topicIconCircleFree]}>
                    <Ionicons name={topic.icon} size={18} color={isHighlighted ? COLORS.primary : COLORS.textMuted} />
                  </View>
                  {isCompleted ? (
                    <View style={styles.topicCheckCircleCompleted}>
                      <Ionicons name="checkmark" size={14} color={COLORS.white} />
                    </View>
                  ) : showLockIcon ? (
                    <Ionicons name="lock-open" size={16} color={COLORS.textMuted} />
                  ) : (
                    <View style={styles.topicCheckCircle}>
                      <View style={styles.topicCheckCircleInner} />
                    </View>
                  )}
                </View>
                <Text style={[styles.topicCardTitle, isHighlighted && styles.topicCardTitleFree]} numberOfLines={2}>
                  {topic.title}
                </Text>
                <Text style={styles.topicCardCount}>{questionIds.length * 10} questions</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Unlock All Topics button - commented out for testing
        <TouchableOpacity style={styles.unlockTopicsBtn} onPress={onPaywall}>
          <Ionicons name="lock-open" size={18} color={COLORS.white} />
          <Text style={styles.unlockTopicsBtnText}>Unlock All Topics</Text>
        </TouchableOpacity>
        */}

        {/* Free-topic-complete celebration + upsell. Only shows once they've
            mastered every question in the free topic and aren't yet Pro. This
            is the peak moment to ask for the sale. */}
        {showFreeTopicCompleteUpsell && (
          <TouchableOpacity style={styles.completeUpsellCard} onPress={onPaywall} activeOpacity={0.85}>
            <View style={styles.completeUpsellBadge}>
              <Ionicons name="checkmark" size={18} color={COLORS.white} />
            </View>
            <Text style={styles.completeUpsellEyebrow}>TEXAS PHARMACY PRACTICE ACT · COMPLETE</Text>
            <Text style={styles.completeUpsellTitle}>Nice work — you mastered all {freeTopicIds.length * 10} free questions.</Text>
            <Text style={styles.completeUpsellBody}>
              Notarial Fees & Rules is the next most-tested area on the PA Notary exam. Keep your momentum going and unlock the remaining {remainingLockedQs * 10} questions.
            </Text>
            <View style={styles.completeUpsellBtn}>
              <Text style={styles.completeUpsellBtnText}>Unlock all {remainingLockedQs * 10} Qs</Text>
              <Ionicons name="arrow-forward" size={16} color={COLORS.textDark} />
            </View>
          </TouchableOpacity>
        )}

        <View style={[styles.readinessCard, { marginTop: 24 }]}>
          <View style={styles.readinessLeft}>
            <ProgressCircle percent={readinessPercent} size={84} />
          </View>
          <View style={styles.readinessRight}>
            <Text style={styles.readinessTitle}>PA Notary Readiness</Text>
            <Text style={styles.readinessSubtitleGold}>{readinessPercent}% mastered</Text>
            <Text style={styles.readinessSubtitle}>{masteredCount * 10} of {QUESTIONS.length * 10} questions</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}> PA Notary Exam Modes</Text>

        <View style={styles.quizGrid}>
          <TouchableOpacity style={[styles.quizCard, styles.quizCardYellow, isOnCooldown && styles.quizCardWithTimer]} onPress={onTodayQuestion}>
            {!isOnCooldown ? (
              <View style={styles.tryMeBadge}>
                <Text style={styles.tryMeText}>TRY ME!</Text>
              </View>
            ) : (
              <View style={styles.completedBadge}>
                <Ionicons name="checkmark-circle" size={14} color={COLORS.green} />
                <Text style={styles.completedText}>DONE</Text>
              </View>
            )}
            {isOnCooldown && (
              <View style={styles.quizCardIconTopRight}>
                <Ionicons name="calendar" size={20} color={COLORS.primary} />
              </View>
            )}
            <Text style={styles.quizCardTitle}>Today's</Text>
            <Text style={styles.quizCardTitle}>question</Text>
            {!isOnCooldown && (
              <View style={styles.quizCardIconContainer}>
                <Ionicons name="calendar" size={28} color={COLORS.primary} />
              </View>
            )}
            {isOnCooldown && <CountdownTimer answeredTimestamp={todayQuestionTimestamp} />}
          </TouchableOpacity>

          <TouchableOpacity style={styles.quizCard} onPress={isPro ? onQuickExam : onPaywall}>
            {!isPro && <View style={styles.starBadge}><Ionicons name="star" size={14} color={COLORS.accent} /></View>}
            <Text style={styles.quizCardSubtitle}>10 questions</Text>
            <Text style={styles.quizCardTitle}>Quick Exam</Text>
            <Text style={styles.quizCardNumber}>10</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quizCard} onPress={isPro ? onRandomSetExam : onPaywall}>
            {!isPro && <View style={styles.starBadge}><Ionicons name="star" size={14} color={COLORS.accent} /></View>}
            <Text style={styles.quizCardTitle}>Random Set</Text>
            <Text style={styles.quizCardTitle}>Exam</Text>
            <View style={styles.quizCardIconContainer}>
              <Ionicons name="shuffle" size={28} color={COLORS.primary} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quizCard} onPress={isPro ? onMissedQuestions : onPaywall}>
            {!isPro && <View style={styles.starBadge}><Ionicons name="star" size={14} color={COLORS.accent} /></View>}
            {missedCount > 0 && (
              <View style={styles.missedCountBadge}>
                <Text style={styles.missedCountText}>{missedCount}</Text>
              </View>
            )}
            <Text style={styles.quizCardTitle}>Missed</Text>
            <Text style={styles.quizCardTitle}>Questions</Text>
            <View style={styles.quizCardIconContainer}>
              <Ionicons name="close" size={28} color="#EF4444" />
            </View>
          </TouchableOpacity>
        </View>

        {!isPro && !showFreeTopicCompleteUpsell && (
          <TouchableOpacity style={styles.promoCard} onPress={onPaywall}>
            <View style={styles.promoContent}>
              <Text style={styles.promoTitle}>Pass your PA Notary exam</Text>
              <Text style={styles.promoTitle}>with confidence</Text>
              <View style={styles.promoBtn}>
                <Text style={styles.promoBtnText}>Unlock all {QUESTIONS.length * 10} Qs</Text>
              </View>
            </View>
            <Text style={styles.promoEmoji}>🏆</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

// ========== QUIZ SCREEN ==========
function QuizScreen({ questions, title, onFinish, onBack }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedList, setMissedList] = useState([]);
  const [correctList, setCorrectList] = useState([]);

  const current = questions[currentIndex];
  const isLast = currentIndex === questions.length - 1;
  const progress = (currentIndex + 1) / questions.length;

  const handleAnswer = (index) => {
    if (answered) return;
    setSelectedAnswer(index);
    setAnswered(true);
    if (index === current.a) {
      setCorrectCount(c => c + 1);
      setCorrectList(c => [...c, current.id]);
    } else {
      setMissedList(m => [...m, current.id]);
    }
  };

  const handleNext = () => {
    if (isLast) {
      onFinish(correctCount, questions.length, missedList, correctList);
      return;
    }
    setCurrentIndex(i => i + 1);
    setSelectedAnswer(null);
    setAnswered(false);
  };

  const handleFinish = () => {
    onFinish(correctCount, questions.length, missedList, correctList);
  };

  // Save partial progress when the user backs out mid-quiz so mastered/missed state
  // stays in sync (e.g. getting a "missed" question right should remove it even if
  // you don't finish the whole session).
  const handleBack = () => {
    const answeredSoFar = correctList.length + missedList.length;
    if (answeredSoFar > 0) {
      onFinish(correctCount, answeredSoFar, missedList, correctList);
      return;
    }
    onBack();
  };

  const getOptionStyle = (index) => {
    if (!answered) return styles.quizOption;
    if (index === current.a) return [styles.quizOption, styles.quizOptionCorrect];
    if (index === selectedAnswer && index !== current.a) return [styles.quizOption, styles.quizOptionWrong];
    return styles.quizOption;
  };

  const getOptionTextStyle = (index) => {
    if (!answered) return styles.quizOptionText;
    if (index === current.a) return [styles.quizOptionText, { color: COLORS.white }];
    if (index === selectedAnswer && index !== current.a) return [styles.quizOptionText, { color: COLORS.white }];
    return styles.quizOptionText;
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.headerSafeArea} edges={['top']}>
        <View style={styles.quizHeader}>
          <TouchableOpacity onPress={handleBack} style={styles.quizBackBtn}>
            <Ionicons name="chevron-back" size={28} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.quizHeaderTitle}>{title}</Text>
          <Ionicons name="bookmark-outline" size={24} color={COLORS.white} />
        </View>
        <View style={styles.quizProgressBar}>
          <View style={[styles.quizProgressFill, { width: `${progress * 100}%` }]} />
        </View>
      </SafeAreaView>

      <ScrollView style={styles.quizContent} contentContainerStyle={{ paddingBottom: 40 }}>
        <Text style={styles.quizCounter}>Question {currentIndex + 1} of {questions.length}</Text>
        <Text style={styles.quizQuestionText}>{current.q}</Text>

        {current.o.map((option, idx) => (
          <TouchableOpacity
            key={idx}
            style={getOptionStyle(idx)}
            onPress={() => handleAnswer(idx)}
            activeOpacity={answered ? 1 : 0.7}
          >
            <Text style={getOptionTextStyle(idx)}>{option}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {answered && (
        <View style={styles.quizBottomBar}>
          <TouchableOpacity style={styles.backToStudyBtn} onPress={isLast ? handleFinish : handleNext}>
            <Text style={styles.backToStudyText}>{isLast ? 'Back to studying' : 'Next question'}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ========== RESULTS SCREEN ==========
function ResultsScreen({ results, onHome, onPaywall }) {
  if (!results) return null;
  const { correct, total } = results;
  const passed = correct >= Math.ceil(total * 0.7);

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.headerSafeArea} edges={['top']}>
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsHeaderTitle}>Test Results</Text>
        </View>
      </SafeAreaView>
      <View style={styles.resultsBody}>
        <View style={styles.resultsScoreCircle}>
          <Text style={styles.resultsScoreText}>{correct}/{total}</Text>
        </View>
        <Text style={[styles.resultsVerdict, { color: passed ? COLORS.green : COLORS.red }]}>
          {passed ? '🎉 Passed!' : '📚 Keep Studying'}
        </Text>
        <Text style={styles.resultsSubtext}>
          {passed ? 'Great job! You\'re on the right track.' : 'Don\'t worry, practice makes perfect!'}
        </Text>
        <Text style={styles.resultsPromo}>
          Unlock all {QUESTIONS.length * 10} questions to maximize your exam readiness
        </Text>
        <TouchableOpacity style={styles.resultsUnlockBtn} onPress={onPaywall}>
          <Text style={styles.resultsUnlockText}>Unlock All Questions</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.resultsHomeBtn} onPress={onHome}>
          <Text style={styles.resultsHomeText}>Back to studying</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ========== STATS SCREEN ==========
function StatsScreen({ masteryScore, masteredIds = [], totalTests, correctAnswers, answeredQuestions, dailyStreak, longestStreak, isPro, onPaywall }) {
  const accuracy = answeredQuestions > 0 ? Math.round((correctAnswers / answeredQuestions) * 100) : 0;
  const masteredCount = masteredIds.length;
  // Gauge percentages: outer=tests(max 20), middle=unique mastered of bank, inner=answered of bank.
  const outerPct = Math.min(Math.round((totalTests / 20) * 100), 100);
  const middlePct = Math.min(Math.round((masteredCount / QUESTIONS.length) * 100), 100);
  const innerPct = Math.min(Math.round((answeredQuestions / QUESTIONS.length) * 100), 100);
  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.statsHeaderSafeArea} edges={['top']}>
        <View style={styles.statsHeader}>
          <Text style={styles.statsHeaderTitle}>Stats</Text>
          <View style={styles.passRateContainer}>
            <View style={styles.passRateRow}>
              <Text style={styles.passRateLabel}>PA Notary Readiness</Text>
              <Text style={styles.passRateValue}>{masteryScore}%</Text>
            </View>
            <View style={styles.progressBarTrack}>
              <View style={[styles.progressBarFill, { width: `${Math.max(masteryScore, 2)}%` }]} />
            </View>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statsSummary}>
          <View style={styles.statsSummaryItem}>
            <Text style={styles.statsSummaryLabel}>Tests taken</Text>
            <View style={styles.statsDot} />
            <Text style={styles.statsSummaryValue}>{totalTests}</Text>
          </View>
          <View style={styles.statsSummaryItem}>
            <Text style={styles.statsSummaryLabel}>Correct answers</Text>
            <View style={[styles.statsDot, { backgroundColor: COLORS.accent }]} />
            <Text style={styles.statsSummaryValue}>{correctAnswers}</Text>
          </View>
          <View style={styles.statsSummaryItem}>
            <Text style={styles.statsSummaryLabel}>Questions taken</Text>
            <View style={[styles.statsDot, { backgroundColor: '#EF4444' }]} />
            <Text style={styles.statsSummaryValue}>{answeredQuestions}</Text>
          </View>
        </View>

        <View style={styles.gaugeContainer}>
          <GaugeArcs outerPct={outerPct} middlePct={middlePct} innerPct={innerPct} />
          <View style={{ position: 'absolute', bottom: 10, alignItems: 'center' }}>
            <Text style={{ fontSize: 22, fontFamily: 'Inter_700Bold', color: COLORS.textDark }}>{masteryScore}%</Text>
            <Text style={{ fontSize: 11, fontFamily: 'Inter_500Medium', color: COLORS.textMuted }}>readiness</Text>
          </View>
        </View>

        <View style={styles.statsList}>
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Tests taken</Text>
            <Text style={styles.statsRowValue}>{totalTests}</Text>
          </View>
          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Questions mastered</Text>
            <Text style={styles.statsRowValue}>{masteredCount * 10} / {QUESTIONS.length * 10}</Text>
          </View>
          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Accuracy</Text>
            <Text style={styles.statsRowValue}>{accuracy}%</Text>
          </View>
          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Correct answers</Text>
            <Text style={styles.statsRowValue}>{correctAnswers}</Text>
          </View>
          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Answered questions</Text>
            <Text style={styles.statsRowValue}>{answeredQuestions}</Text>
          </View>
          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Longest streak</Text>
            <Text style={styles.statsRowValue}>{longestStreak} days</Text>
          </View>
        </View>

        {!isPro && (
          <TouchableOpacity style={styles.promoCard} onPress={onPaywall}>
            <View style={styles.promoContent}>
              <Text style={styles.promoTitle}>Pass your PA Notary exam</Text>
              <Text style={styles.promoTitle}>with confidence</Text>
              <View style={styles.promoBtn}>
                <Text style={styles.promoBtnText}>Unlock all {QUESTIONS.length * 10} Qs</Text>
              </View>
            </View>
            <Text style={styles.promoEmoji}>🏆</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

// ========== SETTINGS SCREEN ==========
function SettingsScreen({ onBack, onPaywall, onRestore, onDebugEntitlement, isPro }) {
  const openUrl = (url) => {
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open link.'));
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.headerSafeArea} edges={['top']}>
        <View style={styles.settingsHeader}>
          <TouchableOpacity onPress={onBack} style={styles.settingsBackBtn}>
            <Ionicons name="chevron-back" size={28} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.settingsHeaderTitle}>Settings</Text>
          <View style={{ width: 36 }} />
        </View>
      </SafeAreaView>

      <ScrollView style={styles.settingsContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.settingsLabel}>Your locale</Text>
        <Text style={styles.settingsValue}>🇺🇸 United States, New York</Text>

        <Text style={[styles.settingsLabel, { marginTop: 20 }]}>Your language</Text>
        <Text style={styles.settingsValue}>🇬🇧 English</Text>

        {!isPro && (
          <TouchableOpacity style={styles.settingsUnlockCard} onPress={onPaywall}>
            <View>
              <Text style={styles.settingsUnlockSmall}>Unlock</Text>
              <Text style={styles.settingsUnlockLarge}>Premium</Text>
            </View>
            <Ionicons name="lock-closed" size={24} color={COLORS.textDark} />
          </TouchableOpacity>
        )}
        {isPro && (
          <View style={[styles.settingsUnlockCard, { backgroundColor: COLORS.primary }]}>
            <View>
              <Text style={[styles.settingsUnlockSmall, { color: COLORS.white }]}>Status</Text>
              <Text style={[styles.settingsUnlockLarge, { color: COLORS.white }]}>Premium Active</Text>
            </View>
            <Ionicons name="checkmark-circle" size={28} color={COLORS.white} />
          </View>
        )}

        <View style={styles.settingsList}>
          <View style={styles.settingsRow}>
            <Text style={styles.settingsRowLabel}>Exam mode</Text>
            <Text style={styles.settingsRowValue}>Full set</Text>
          </View>
          <View style={styles.settingsDivider} />
          <View style={styles.settingsRow}>
            <Text style={styles.settingsRowLabel}>Locale</Text>
            <Text style={styles.settingsRowValue}>🇺🇸 Pennsylvania, USA</Text>
          </View>
          <View style={styles.settingsDivider} />
          <View style={styles.settingsRow}>
            <Text style={styles.settingsRowLabel}>Topics</Text>
            <Text style={styles.settingsRowValue}>All</Text>
          </View>
          <View style={styles.settingsDivider} />
          <TouchableOpacity
            style={styles.settingsRow}
            onPress={onRestore}
            onLongPress={onDebugEntitlement}
            activeOpacity={0.7}
          >
            <Text style={styles.settingsRowLabel}>Restore purchases</Text>
            <Ionicons name="refresh" size={22} color={COLORS.textMuted} />
          </TouchableOpacity>
          <View style={styles.settingsDivider} />
          <TouchableOpacity style={styles.settingsRow} onPress={() => openUrl(APPLE_EULA_URL)} activeOpacity={0.7}>
            <Text style={styles.settingsRowLabel}>Terms of use</Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.textMuted} />
          </TouchableOpacity>
          <View style={styles.settingsDivider} />
          <TouchableOpacity style={styles.settingsRow} onPress={() => openUrl(PRIVACY_POLICY_URL)} activeOpacity={0.7}>
            <Text style={styles.settingsRowLabel}>Privacy policy</Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

// ========== TOPIC DETAIL SCREEN ==========
function TopicDetailScreen({ topic, topicProgress, masteredIds = [], isPro, onBack, onStartExam, onStartChapter, onPaywall }) {
  const questionIds = getTopicQuestionIds(topic);
  const questionCount = questionIds.length;
  const progress = topicProgress?.[topic.id];
  const passRate = progress?.percentage || 0;
  const incorrectCount = progress?.missedIds?.length || 0;
  const isCompleted = progress?.completed || false;
  const masteredSet = new Set(masteredIds);

  // Access gate: for the free topic anyone can practice; for all others you need Pro.
  const isLocked = !topic.isFree && !isPro;
  // Auto-show the paywall after a short browse window so the user can see all the
  // chapters they're about to unlock, then gets hit with the offer once desire is built.
  const autoPaywallShownRef = useRef(false);
  useEffect(() => {
    if (!isLocked) return;
    if (autoPaywallShownRef.current) return;
    const timer = setTimeout(() => {
      autoPaywallShownRef.current = true;
      onPaywall();
    }, 3500);
    return () => clearTimeout(timer);
  }, [isLocked, onPaywall]);

  const handleStartExam = () => {
    if (isLocked) {
      onPaywall();
      return;
    }
    onStartExam && onStartExam();
  };
  const handleStartChapter = (chapter) => {
    if (isLocked) {
      onPaywall();
      return;
    }
    onStartChapter && onStartChapter(chapter);
  };
  
  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.headerSafeArea} edges={['top']}>
        <View style={styles.topicDetailHeader}>
          <TouchableOpacity onPress={onBack} style={styles.topicDetailBackBtn}>
            <Ionicons name="chevron-back" size={28} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.topicDetailHeaderTitle}>{topic.title}</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.topicDetailPassRate}>
          <View style={styles.topicDetailPassRateRow}>
            <Text style={styles.topicDetailPassRateLabel}>Pass rate</Text>
            <Text style={styles.topicDetailPassRateValue}>{passRate}%</Text>
          </View>
          <View style={styles.topicDetailProgressTrack}>
            <View style={[styles.topicDetailProgressFill, { width: `${passRate}%` }]} />
          </View>
        </View>
      </SafeAreaView>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topicFilterRow}>
          <TouchableOpacity style={styles.topicFilterBtn}>
            <Ionicons name="bookmark" size={16} color={COLORS.primary} />
            <Text style={styles.topicFilterBtnText}>Saved</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.topicFilterBtn}>
            <Ionicons name="close" size={16} color={COLORS.red} />
            <Text style={styles.topicFilterBtnText}>Incorrect{incorrectCount > 0 ? ` (${incorrectCount})` : ''}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.topicTestCard} onPress={handleStartExam} activeOpacity={0.8}>
          <Text style={styles.topicTestCardNumber}>All</Text>
          <View style={styles.topicTestCardContent}>
            <Text style={styles.topicTestCardQuestions}>{questionCount * 10} questions</Text>
            <View style={styles.topicTestCardProgress}>
              <View style={[styles.topicTestCardProgressFill, { width: `${passRate}%` }]} />
            </View>
          </View>
          {isCompleted ? (
            <View style={[styles.topicTestCardArrow, { backgroundColor: COLORS.green }]}>
              <Ionicons name="checkmark" size={20} color={COLORS.white} />
            </View>
          ) : isLocked ? (
            <View style={[styles.topicTestCardArrow, { backgroundColor: COLORS.textMuted }]}>
              <Ionicons name="lock-closed" size={18} color={COLORS.white} />
            </View>
          ) : (
            <View style={styles.topicTestCardArrow}>
              <Ionicons name="arrow-forward" size={20} color={COLORS.white} />
            </View>
          )}
        </TouchableOpacity>

        {topic.chapters && topic.chapters.length > 1 && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 20, marginBottom: 12 }]}>
              Chapters{isLocked ? ' · Preview' : ''}
            </Text>
            {topic.chapters.map((chapter, idx) => {
              const chapterCount = chapter.questionIds?.length || 0;
              const masteredInChapter = (chapter.questionIds || []).filter((id) => masteredSet.has(id)).length;
              const chapterPct = chapterCount > 0 ? Math.round((masteredInChapter / chapterCount) * 100) : 0;
              const chapterDone = chapterCount > 0 && masteredInChapter === chapterCount;
              return (
                <TouchableOpacity
                  key={chapter.id}
                  style={styles.topicTestCard}
                  onPress={() => handleStartChapter(chapter)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.topicTestCardNumber}>{String(idx + 1).padStart(2, '0')}</Text>
                  <View style={styles.topicTestCardContent}>
                    <Text style={styles.topicTestCardQuestions}>{chapter.title}</Text>
                    <Text style={[styles.topicTestCardQuestions, { fontSize: 12, color: COLORS.textMuted, fontFamily: 'Inter_500Medium' }]}>
                      {isLocked
                        ? `${chapterCount * 10} questions · locked`
                        : `${masteredInChapter * 10} / ${chapterCount * 10} mastered · ${chapterPct}%`}
                    </Text>
                    <View style={styles.topicTestCardProgress}>
                      <View style={[styles.topicTestCardProgressFill, { width: `${isLocked ? 0 : chapterPct}%` }]} />
                    </View>
                  </View>
                  {chapterDone && !isLocked ? (
                    <View style={[styles.topicTestCardArrow, { backgroundColor: COLORS.green }]}>
                      <Ionicons name="checkmark" size={20} color={COLORS.white} />
                    </View>
                  ) : isLocked ? (
                    <View style={[styles.topicTestCardArrow, { backgroundColor: COLORS.textMuted }]}>
                      <Ionicons name="lock-closed" size={18} color={COLORS.white} />
                    </View>
                  ) : (
                    <View style={styles.topicTestCardArrow}>
                      <Ionicons name="arrow-forward" size={20} color={COLORS.white} />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {!isPro && (
          <TouchableOpacity style={styles.topicPromoCard} onPress={onPaywall}>
            <View style={styles.topicPromoContent}>
              <Text style={styles.topicPromoTitle}>Pass your PA Notary exam</Text>
              <Text style={styles.topicPromoTitle}>with confidence</Text>
              <View style={styles.topicPromoBtn}>
                <Text style={styles.topicPromoBtnText}>Unlock all topics</Text>
              </View>
            </View>
            <Text style={styles.topicPromoEmoji}>🏆</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ========== STYLES ==========
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },

  // ===== HEADER =====
  headerSafeArea: {
    backgroundColor: COLORS.primary,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 28,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 34,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  settingsBtn: {
    padding: 8,
  },

  // ===== CALENDAR =====
  calendarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 26,
  },
  calendarDay: {
    flex: 1,
    alignItems: 'center',
  },
  calendarDayText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: 'Inter_500Medium',
    marginBottom: 8,
  },
  calendarDateCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarDateCircleActive: {
    backgroundColor: COLORS.white,
  },
  calendarDateText: {
    fontSize: 14,
    color: COLORS.white,
    fontFamily: 'Inter_600SemiBold',
  },
  calendarDateTextActive: {
    color: COLORS.primary,
  },
  streakText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    fontFamily: 'Inter_500Medium',
    marginBottom: 12,
    marginLeft: 'auto',
  },

  // ===== ACTION BUTTONS =====
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  unlockBtn: {
    flex: 1.1,
    backgroundColor: COLORS.accent,
    paddingVertical: 18,
    minHeight: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockBtnText: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },
  unlockBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockIconBadge: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.06)',
  },
  freeTestBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingVertical: 18,
    minHeight: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeTestBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.white,
  },

  // ===== TOPIC CARDS =====
  topicCard: {
    width: 160,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    marginRight: 12,
    minHeight: 145,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  topicCardFree: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
  },
  topicCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  topicIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topicIconCircleFree: {
    backgroundColor: '#C7D2FE',
  },
  topicCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topicCheckCircleCompleted: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.green,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topicCheckCircleInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'transparent',
  },
  topicCardTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    lineHeight: 20,
    marginBottom: 6,
  },
  topicCardTitleFree: {
    color: COLORS.primary,
  },
  topicCardCount: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
  },
  unlockTopicsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    width: '90%',
    backgroundColor: COLORS.green,
    borderRadius: 24,
    paddingVertical: 14,
    marginTop: 16,
    marginBottom: 8,
    gap: 8,
  },
  unlockTopicsBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.white,
  },

  // ===== READINESS CARD =====
  readinessCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 26,
  },
  readinessLeft: {
    marginRight: 16,
  },
  // progressRing and progressText replaced by ProgressCircle SVG component
  readinessRight: {
    flex: 1,
  },
  readinessTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
    marginBottom: 4,
  },
  readinessSubtitle: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: 'rgba(255,255,255,0.7)',
  },
  readinessSubtitleGold: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: '#FACC15',
  },

  // ===== SECTION TITLE =====
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    marginBottom: 16,
  },

  // ===== QUIZ GRID =====
  quizGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  quizCard: {
    width: (width - 46) / 2,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    minHeight: 135,
    justifyContent: 'flex-end',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  quizCardYellow: {
    backgroundColor: COLORS.cardYellow,
    borderWidth: 1.5,
    borderColor: COLORS.cardYellowBorder,
  },
  quizCardWithTimer: {
    minHeight: 155,
    paddingTop: 40,
  },
  tryMeBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  tryMeText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    letterSpacing: 0.5,
  },
  completedBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
    marginTop: -2,
    marginBottom: 12,
  },
  completedText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: COLORS.green,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(59, 76, 202, 0.15)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
    marginTop: 12,
    alignSelf: 'stretch',
  },
  countdownPillText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  quizCardIconTopRight: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  missedCountBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  missedCountText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    color: '#DC2626',
  },
  quizCardTitle: {
    fontSize: 19,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    lineHeight: 24,
  },
  quizCardSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  quizCardIconContainer: {
    position: 'absolute',
    bottom: 14,
    right: 14,
  },
  quizCardNumber: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    fontSize: 36,
    fontFamily: 'Inter_700Bold',
    color: COLORS.primary,
  },

  // ===== PROMO CARD =====
  promoCard: {
    backgroundColor: COLORS.green,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
  },
  promoContent: {
    flex: 1,
  },
  promoTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
    lineHeight: 26,
  },
  promoBtn: {
    backgroundColor: COLORS.greenDark,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  promoBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.white,
  },
  promoEmoji: {
    fontSize: 52,
    marginLeft: 12,
  },

  // ===== FREE-TOPIC-COMPLETE UPSELL CARD =====
  // A gold "victory" card that only shows once the user has mastered every
  // question in the free topic. Its job is to convert the dopamine moment of
  // completion into a subscription.
  completeUpsellCard: {
    backgroundColor: COLORS.accent,
    borderRadius: 18,
    padding: 20,
    marginTop: 20,
    borderWidth: 2,
    borderColor: COLORS.accentDark,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  completeUpsellBadge: {
    position: 'absolute',
    top: -12,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: COLORS.white,
  },
  completeUpsellEyebrow: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    letterSpacing: 0.8,
    opacity: 0.7,
    marginBottom: 6,
  },
  completeUpsellTitle: {
    fontSize: 19,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    lineHeight: 26,
    marginBottom: 8,
  },
  completeUpsellBody: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textDark,
    lineHeight: 20,
    opacity: 0.85,
    marginBottom: 14,
  },
  completeUpsellBtn: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  completeUpsellBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },

  // ===== STATS HEADER =====
  statsHeaderSafeArea: {
    backgroundColor: COLORS.primary,
  },
  statsHeader: {
    backgroundColor: COLORS.primary,
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  statsHeaderTitle: {
    fontSize: 32,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
    marginBottom: 16,
  },
  passRateContainer: {
    width: '100%',
  },
  passRateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  passRateLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: 'rgba(255,255,255,0.8)',
  },
  passRateValue: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 4,
  },

  // ===== STATS SUMMARY =====
  statsSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statsSummaryItem: {
    alignItems: 'center',
  },
  statsSummaryLabel: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.textDark,
    marginBottom: 6,
  },
  statsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginBottom: 6,
  },
  statsSummaryValue: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },

  // ===== GAUGE =====
  gaugeContainer: {
    alignItems: 'center',
    paddingVertical: 30,
  },

  // ===== STATS LIST =====
  statsList: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
  },
  statsRowLabel: {
    fontSize: 17,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textDark,
  },
  statsRowValue: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },
  statsDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  // ===== SETTINGS =====
  settingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingBottom: 28,
  },
  settingsBackBtn: {
    padding: 4,
  },
  settingsHeaderTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  settingsContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  settingsLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  settingsValue: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    marginBottom: 4,
  },
  settingsUnlockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    padding: 20,
    marginTop: 24,
  },
  settingsUnlockSmall: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  settingsUnlockLarge: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },
  settingsList: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    marginTop: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 20,
    backgroundColor: COLORS.white,
  },
  settingsRowLabel: {
    fontSize: 17,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textDark,
  },
  settingsRowValue: {
    fontSize: 17,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.primary,
  },
  settingsDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  // ===== TOPIC DETAIL =====
  topicDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.primary,
  },
  topicDetailBackBtn: {
    padding: 4,
  },
  topicDetailHeaderTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
    flex: 1,
    textAlign: 'center',
  },
  topicDetailPassRate: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  topicDetailPassRateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  topicDetailPassRateLabel: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: 'rgba(255,255,255,0.8)',
  },
  topicDetailPassRateValue: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  topicDetailProgressTrack: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  topicDetailProgressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 4,
  },
  topicFilterRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
    marginBottom: 24,
  },
  topicFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  topicFilterBtnText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.textDark,
  },
  topicTestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  topicTestCardNumber: {
    fontSize: 36,
    fontFamily: 'Inter_700Bold',
    color: COLORS.border,
    marginRight: 16,
  },
  topicTestCardContent: {
    flex: 1,
  },
  topicTestCardQuestions: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.textDark,
    marginBottom: 8,
  },
  topicTestCardProgress: {
    height: 4,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  topicTestCardProgressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 2,
  },
  topicTestCardArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  topicPromoCard: {
    backgroundColor: COLORS.green,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  topicPromoContent: {
    flex: 1,
  },
  topicPromoTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
    lineHeight: 24,
  },
  topicPromoBtn: {
    backgroundColor: COLORS.greenDark,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  topicPromoBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.white,
  },
  topicPromoEmoji: {
    fontSize: 48,
    marginLeft: 10,
  },

  // ===== TAB BAR =====
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    paddingTop: 12,
    borderTopWidth: 0,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    marginTop: 4,
  },
  tabLabelActive: {
    color: COLORS.primary,
  },

  // ===== STUDIED DOT =====
  studiedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.green,
    marginTop: 4,
  },

  // ===== LOCK BADGE =====
  lockBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  starBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
  },

  // ===== QUIZ SCREEN =====
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.primary,
  },
  quizBackBtn: {
    padding: 4,
  },
  quizHeaderTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  quizProgressBar: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  quizProgressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
  },
  quizContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  quizCounter: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    marginBottom: 12,
  },
  quizQuestionText: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
    lineHeight: 28,
    marginBottom: 28,
  },
  quizOption: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quizOptionCorrect: {
    backgroundColor: '#86D67C',
    borderColor: '#86D67C',
  },
  quizOptionWrong: {
    backgroundColor: '#F87171',
    borderColor: '#F87171',
  },
  quizOptionText: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textDark,
    lineHeight: 22,
  },
  quizBottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 20,
    backgroundColor: COLORS.background,
  },
  backToStudyBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  backToStudyText: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },

  // ===== RESULTS SCREEN =====
  resultsHeader: {
    backgroundColor: COLORS.primary,
    paddingVertical: 18,
    alignItems: 'center',
  },
  resultsHeaderTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: COLORS.white,
  },
  resultsBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  resultsScoreCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 8,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  resultsScoreText: {
    fontSize: 36,
    fontFamily: 'Inter_700Bold',
    color: COLORS.primary,
  },
  resultsVerdict: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    marginBottom: 8,
  },
  resultsSubtext: {
    fontSize: 16,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 32,
  },
  resultsPromo: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 16,
  },
  resultsUnlockBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 40,
    marginBottom: 12,
    width: '100%',
    alignItems: 'center',
  },
  resultsUnlockText: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
    color: COLORS.textDark,
  },
  resultsHomeBtn: {
    paddingVertical: 14,
  },
  resultsHomeText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.primary,
  },
});
