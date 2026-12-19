// 1. Firebase Console → Project settings → General → "Your apps" → Web app (</>)
// 2. Скопируйте сюда объект firebaseConfig.
// Эти ключи не секретные: защита данных обеспечивается правилами firestore.rules.
export const firebaseConfig = {
  apiKey: "AIzaSyDWQDsmuG8BthKOXaNUMTIcAFUlne9kYLQ",
  authDomain: "cybersecurity-33fc5.firebaseapp.com",
  projectId: "cybersecurity-33fc5",
  storageBucket: "cybersecurity-33fc5.firebasestorage.app",
  messagingSenderId: "240934124189",
  appId: "1:240934124189:web:8895c718a1b3e97e743274"
};

// Пороги детектора аномалий (для демонстрации занижены, чтобы их легко было превысить)
export const LIMITS = {
  downloadsPerHour: 20,   // в реальной системе 100
  maxSessions: 2,         // одновременных активных сессий
  maxDevices: 3,          // разных устройств за 7 дней
  botIntervalSec: 2       // скачивания чаще, чем раз в 2 секунды, подряд 5 раз = бот
};
