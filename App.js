import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaView, StatusBar, View } from 'react-native';
import Routes from './src/routes';
import 'react-native-gesture-handler';
import ScenarioBook from './src/features/scenarioBook/ScenarioBook';

export default function App() {
  return (
    <NavigationContainer>
      <View style={{flex: 1}}>
        <Routes />
        <SafeAreaView style={{backgroundColor: '#FFFFFF'}}>
          <ScenarioBook />
        </SafeAreaView>
        <StatusBar backgroundColor="#131313" barStyle="light-content" />
      </View>
    </NavigationContainer>
  );
}
