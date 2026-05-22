import React from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";

export default function MapImpl() {
  return (
    <View style={styles.container}>
      <MapView
        style={StyleSheet.absoluteFillObject}
        initialRegion={{
          latitude: 14.5995,
          longitude: 120.9842,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
      >
        <Marker coordinate={{ latitude: 14.5995, longitude: 120.9842 }} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 250, borderRadius: 12, overflow: "hidden" },
});
