const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs } = require('firebase/firestore');

const app = initializeApp({
  projectId: 'tripsync-5242d',
  apiKey: 'AIzaSyDHKTYOvt7F6T54SHza7PsnNdx7YDzsn80',
  appId: '1:89931973312:web:cbf8a96dffe387293de325'
});
const db = getFirestore(app);

async function test() {
  const colRef = collection(db, 'trips');
  const snap = await getDocs(colRef);
  snap.forEach(doc => {
    console.log("Trip: " + doc.id);
  });
}
test();
