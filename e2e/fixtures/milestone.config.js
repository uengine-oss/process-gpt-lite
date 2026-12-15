export default {
  testDir:'../tests/feature', testMatch:'milestone-trip-reminders.spec.js',
  outputDir:process.env.HOME+'/playwright', workers:1, timeout:60000,
  use:{ locale:'ko-KR', viewport:{width:1280,height:800},video:{mode:'on',size:{width:1280,height:800}}, launchOptions:{slowMo:180} }
}
