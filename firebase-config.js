// 1. Firebase Console → Project settings → General → "Your apps" → Web app (</>)
// 2. firebaseConfig объектісін осында көшіріңіз.
// Бұл кілттер құпия емес: деректерді firestore.rules ережелері қорғайды.
export const firebaseConfig = {
  apiKey: "AIzaSyDWQDsmuG8BthKOXaNUMTIcAFUlne9kYLQ",
  authDomain: "cybersecurity-33fc5.firebaseapp.com",
  projectId: "cybersecurity-33fc5",
  storageBucket: "cybersecurity-33fc5.firebasestorage.app",
  messagingSenderId: "240934124189",
  appId: "1:240934124189:web:8895c718a1b3e97e743274"
};

// Аномалия детекторының шектері (көрсету үшін оңай асып кетуге болатындай төмендетілген)
export const LIMITS = {
  downloadsPerHour: 20,   // нақты жүйеде 100
  maxSessions: 2,         // бір мезгілдегі белсенді сессиялар
  maxDevices: 3,          // 7 күнде әртүрлі құрылғылар
  botIntervalSec: 2,      // 2 секундта бір реттен жиі жүктеу, қатарынан 5 рет = бот
  sameResourceRow: 15     // бір ресурс қатарынан (нақты жүйеде шығарылымның 30 мақаласы)
};
