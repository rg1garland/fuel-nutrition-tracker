/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'FuelWidget',
  displayName: 'Fuel',
  icon: '../../assets/icon.png',
  deploymentTarget: '17.0',
  entitlements: {
    // Placeholder id. Must match APP_GROUP in src/lib/widgetSync.ts and be enabled for both targets in the Apple developer account.
    'com.apple.security.application-groups': ['group.com.example.fuel'],
  },
});
