module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(jest-)?react-native|@react-native(-community)?|@react-navigation)',
  ],
  // Shifa Code is a separate untracked working copy, not part of the app test suite.
  testPathIgnorePatterns: ['<rootDir>/Shifa Code/'],
};
