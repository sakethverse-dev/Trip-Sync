const { initializeApp } = require('firebase/app');
const { getFirestore, doc, getDoc } = require('firebase/firestore');

const app = initializeApp({
  projectId: 'tripsync-5242d',
  apiKey: 'AIzaSyDHKTYOvt7F6T54SHza7PsnNdx7YDzsn80',
  appId: '1:89931973312:web:cbf8a96dffe387293de325'
});
const db = getFirestore(app);

async function test() {
  const docRef = doc(db, 'trips', '2Z6IO1');
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    console.log(JSON.stringify(docSnap.data().members, null, 2));
    console.log(JSON.stringify(docSnap.data().expenses, null, 2));
  } else {
    console.log('No such document!');
  }
}
test();
