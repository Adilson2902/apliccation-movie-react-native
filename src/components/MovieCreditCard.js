import * as React from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';

const imageBase = 'https://image.tmdb.org/t/p/w500';

// Favorites store a full URL. Cast entries use a relative TMDB path.
function imageUri(value) {
  if (typeof value !== 'string') return null;
  const path = value.trim();
  if (/^\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)) {
    return imageBase + path;
  }
  if (/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)) {
    return path;
  }
  return null;
}

function Artwork({uri, placeholder}) {
  const [failed, setFailed] = React.useState(false);
  if (!uri || failed) {
    return (
      <View style={[styles.image, styles.placeholder]}>
        <Text style={styles.caption}>{placeholder}</Text>
      </View>
    );
  }
  return (
    <Image
      accessible={false}
      style={styles.image}
      source={{uri}}
      onError={() => setFailed(true)}
    />
  );
}

export default function MovieCreditCard({image, title, subtitle, placeholder}) {
  const uri = imageUri(image);
  return (
    <View
      accessible
      accessibilityLabel={title + '. ' + subtitle}
      style={styles.card}>
      <Artwork key={uri || 'missing'} uri={uri} placeholder={placeholder} />
      <View style={styles.details}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    marginVertical: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7DFE9',
  },
  image: {width: 82, height: 123, borderRadius: 7, backgroundColor: '#EDF2F7'},
  placeholder: {justifyContent: 'center', padding: 5},
  caption: {fontSize: 13, textAlign: 'center', color: '#34465B'},
  details: {flex: 1, minWidth: 0, marginLeft: 14},
  title: {fontSize: 17, fontWeight: '700', color: '#182334'},
  subtitle: {marginTop: 5, fontSize: 14, color: '#475973'},
});
