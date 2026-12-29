import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FoodApiError, lookupBarcode } from '../lib/foodApi';
import { findByBarcode } from '../core/foodList';
import { keepFood } from '../lib/viewedFoods';
import { useStore } from '../store';
import { Body, Btn, Card, Muted } from '../ui/components';
import { useColors } from '../ui/theme';

export default function Scan() {
  const router = useRouter();
  const { slot, date } = useLocalSearchParams<{ slot?: string; date?: string }>();
  const carry = { ...(slot ? { slot: String(slot) } : {}), ...(date ? { date: String(date) } : {}) };
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const busy = useRef(false);
  const [missing, setMissing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One layout while the permission is checked and after, so the buttons do not move or change under a finger.
  if (!permission?.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
        <Card>
          <Body>Fuel uses the camera only to read food barcodes. Nothing is recorded or saved.</Body>
          <Btn label="Allow camera" onPress={requestPermission} disabled={!permission} />
          <Btn label="Type the number instead" variant="secondary" onPress={() => router.dismissTo({ pathname: '/add-food', params: { ...carry, typeBarcode: 'true' } })} />
        </Card>
      </View>
    );
  }

  async function onScanned(code: string) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setMissing(null);
    try {
      const food = findByBarcode(useStore.getState().foods, code) ?? (await lookupBarcode(code));
      if (food) {
        keepFood(food);
        router.replace({ pathname: '/food/[id]', params: { id: food.id, ...carry } });
        return;
      }
      setMissing(code);
      return;
    } catch (e) {
      setError(e instanceof FoodApiError ? e.message : 'Lookup failed.');
    }
    // A short pause, so a barcode held in view does not ask a failing server many times a second.
    setTimeout(() => { busy.current = false; }, 2000);
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={({ data }) => void onScanned(data)}
      />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, textShadowColor: '#000', textShadowRadius: 4 }}>Line the barcode up inside the box</Text>
        <View style={{ width: '84%', aspectRatio: 1.9, borderRadius: 16, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: '88%', height: 2, backgroundColor: 'rgba(255,70,70,0.85)' }} />
        </View>
      </View>
      <Pressable
        role="button"
        accessibilityLabel="Close scanner"
        onPress={() => router.back()}
        style={{ position: 'absolute', top: insets.top + 8, left: 16, minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>‹ Back</Text>
      </Pressable>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, gap: 8 }}>
        {missing ? (
          <Card>
            <Body>{`No product found for ${missing}.`}</Body>
            <Btn label="Create a custom food" onPress={() => router.replace({ pathname: '/food/new', params: { barcode: missing, ...carry } })} />
            <Btn label="Scan again" variant="secondary" onPress={() => { setMissing(null); busy.current = false; }} />
          </Card>
        ) : (
          <Card>
            <Muted>{error ?? 'Hold steady. It scans on its own.'}</Muted>
            <Btn label="Type the number instead" variant="secondary" onPress={() => router.dismissTo({ pathname: '/add-food', params: { ...carry, typeBarcode: 'true' } })} />
          </Card>
        )}
      </View>
    </View>
  );
}
