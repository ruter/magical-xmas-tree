import React, { useState } from 'react';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Experience } from './components/Experience';

const App: React.FC = () => {
  const [started, setStarted] = useState(false);

  return (
    <>
      {!started && <WelcomeScreen onStart={() => setStarted(true)} />}
      {started && <Experience />}
    </>
  );
};

export default App;
