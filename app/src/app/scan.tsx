import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { FoodApiError, lookupBarcode } from '../lib/foodApi';
import { useStore } from '../store';
import { Body, Btn, Card, Muted } from '../ui/components';
import { useColors } from '../ui/theme';

export default function Scan() {
  const router = useRouter();
  const colors = useColors();
  const upsertFood = useStore((s) => s.upsertFood);
  const [permission, requestPermission] = useCameraPermissions();
  const busy = useRef(false);
  const [missing, setMissing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!permission) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16, gap: 12 }}>
        <Card>
          <Body>Fuel uses the camera only to read food barcodes. Nothing is recorded or saved.</Body>
          <Btn label="Allow camera" onPress={requestPermission} />
          <Btn label="Type the number instead" variant="secondary" onPress={() => router.back()} />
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
      const food = await lookupBarcode(code);
      if (food) {
        upsertFood(food);
        router.replace({ pathname: '/food/[id]', params: { id: food.id } });
        return;
      }
      setMissing(code);
      return;
    } catch (e) {
      setError(e instanceof FoodApiError ? e.message : 'Lookup failed.');
    }
    busy.current = false;
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={({ data }) => void onScanned(data)}
      />
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, gap: 8 }}>
        {missing ? (
          <Card>
            <Body>{`No product found for ${missing}.`}</Body>
            <Btn label="Create a custom food" onPress={() => router.replace({ pathname: '/food/new', params: { barcode: missing } })} />
            <Btn label="Scan again" variant="secondary" onPress={() => { setMissing(null); busy.current = false; }} />
          </Card>
        ) : (
          <Card><Muted>{error ?? 'Point the camera at a barcode.'}</Muted></Card>
        )}
      </View>
    </View>
  );
}
