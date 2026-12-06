// Reminders are scheduled on the phone, which needs no push entitlement. expo-notifications adds
// "aps-environment" on its own, and the App Store signing profile does not include push, so the
// build fails. This removes the entitlement again.
const { withEntitlementsPlist } = require("expo/config-plugins");

module.exports = function withoutPush(config) {
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults["aps-environment"];
    return c;
  });
};
