import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Platform,
  BackHandler,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import gameHtmlTemplate from './generated/gameHtml';

// The game HTML is bundled in the app, so VS Computer and local 2-player
// work with zero network. Only Online mode needs connectivity. The baseUrl
// gives the page the game's real origin: WebSocket + telemetry requests are
// same-origin-allowed and localStorage keeps working, while the HTML itself
// never leaves the device.
const BASE_URL = 'https://hockey-air.onrender.com';
const DIFFICULTIES = ['easy', 'medium', 'hard', 'pro'];
const WINNING_SCORES = [3, 5, 7, 10];

function MenuButton({ label, hint, onPress }) {
  return (
    <TouchableOpacity style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
      {hint ? <Text style={styles.buttonHint}>{hint}</Text> : null}
    </TouchableOpacity>
  );
}

function HomeScreen({ onSelect }) {
  return (
    <>
      <Text style={styles.title}>AIR HOCKEY</Text>
      <Text style={styles.subtitle}>NEON EDITION</Text>
      <MenuButton label="VS COMPUTER" hint="1 Player" onPress={() => onSelect('ai')} />
      <MenuButton label="VS PLAYER 2" hint="Same Device" onPress={() => onSelect('2p')} />
      <MenuButton label="ONLINE" hint="Multiplayer" onPress={() => onSelect('online')} />
      <Text style={styles.note}>
        VS Computer and 2-player work offline.
        {'\n'}
        Online needs an internet connection.
      </Text>
    </>
  );
}

function SetupScreen({ mode, onStart, onBack }) {
  const [difficulty, setDifficulty] = useState('easy');
  const [winning, setWinning] = useState(7);

  return (
    <>
      <Text style={styles.heading}>{mode === 'ai' ? 'VS COMPUTER' : '2 PLAYERS'}</Text>
      {mode === 'ai' && (
        <>
          <Text style={styles.rowLabel}>DIFFICULTY</Text>
          <View style={styles.row}>
            {DIFFICULTIES.map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.pick, difficulty === d && styles.pickActive]}
                onPress={() => setDifficulty(d)}
              >
                <Text style={[styles.pickText, difficulty === d && styles.pickTextActive]}>
                  {d.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
      <Text style={styles.rowLabel}>FIRST TO</Text>
      <View style={styles.row}>
        {WINNING_SCORES.map((n) => (
          <TouchableOpacity
            key={n}
            style={[styles.pick, winning === n && styles.pickActive]}
            onPress={() => setWinning(n)}
          >
            <Text style={[styles.pickText, winning === n && styles.pickTextActive]}>{n}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <MenuButton
        label="START GAME"
        onPress={() =>
          onStart(mode === 'ai' ? { mode: 'ai', difficulty, winning } : { mode: '2p', winning })
        }
      />
      <TouchableOpacity style={styles.backButton} onPress={onBack}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>
    </>
  );
}

function GameScreen({ params }) {
  // Swap the launcher marker for this match's settings before mounting.
  const html = useMemo(
    () => gameHtmlTemplate.replace('"__GAME_PARAMS__"', JSON.stringify(params)),
    [params]
  );

  return (
    <View style={styles.gameWrap}>
      <StatusBar hidden />
      <WebView
        source={{ html, baseUrl: BASE_URL }}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsInlineMediaPlayback
        javaScriptEnabled
        domStorageEnabled
        allowsBackForwardNavigationGestures={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        cacheEnabled={false}
      />
    </View>
  );
}

export default function App() {
  const [screen, setScreen] = useState({ name: 'home' });

  // Hardware back pops to the menu instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.name !== 'home') {
        setScreen({ name: 'home' });
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [screen.name]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000" />
        {screen.name === 'home' && (
          <HomeScreen
            onSelect={(mode) =>
              mode === 'online'
                ? setScreen({ name: 'game', params: { mode: 'online' } })
                : setScreen({ name: 'setup', mode })
            }
          />
        )}
        {screen.name === 'setup' && (
          <SetupScreen
            mode={screen.mode}
            onStart={(params) => setScreen({ name: 'game', params })}
            onBack={() => setScreen({ name: 'home' })}
          />
        )}
        {screen.name === 'game' && <GameScreen params={screen.params} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  gameWrap: {
    flex: 1,
    backgroundColor: '#000',
  },
  title: {
    color: '#fff',
    fontSize: 32,
    fontWeight: 'bold',
    letterSpacing: 4,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginBottom: 4,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 12,
    letterSpacing: 3,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginBottom: 40,
  },
  heading: {
    color: '#ff0',
    fontSize: 18,
    letterSpacing: 4,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginBottom: 28,
    textShadowColor: 'rgba(255,255,0,0.6)',
    textShadowRadius: 12,
  },
  rowLabel: {
    color: 'rgba(255,255,255,0.3)',
    fontSize: 11,
    letterSpacing: 2,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  pick: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  pickActive: {
    borderColor: '#ff0',
  },
  pickText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    letterSpacing: 1,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  pickTextActive: {
    color: '#ff0',
  },
  button: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 4,
    width: '100%',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    letterSpacing: 3,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  buttonHint: {
    color: 'rgba(255,255,255,0.35)',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  note: {
    color: 'rgba(255,255,255,0.25)',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 18,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  backButton: {
    paddingVertical: 8,
    marginTop: 8,
  },
  backText: {
    color: 'rgba(255,255,255,0.3)',
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
