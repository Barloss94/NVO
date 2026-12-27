// A08: explicit release preset for the isolated nvo-portal-demo Edge function.
// Deno's actual configuration always wins, except for the deliberately closed
// maintenance package. No production service imports this preset.
import {notificationFlags} from '../../src/lib/portal/notifications.mjs';
export function demoReleaseEnvironment(runtime,maintenance=false){
 const flags={...Object.fromEntries(notificationFlags.map(flag=>[flag,'true'])),NVO_PORTAL_DASHBOARD_TEST:'true',NVO_PORTAL_PROFILE_TEST:'true',NVO_PORTAL_PROFILE_DETAILS_TEST:'true',NVO_PORTAL_PROFILE_SECURITY_TEST:'true',NVO_PORTAL_ORGANIZATION_TEST:'true'};
 return {...flags,...runtime,...(maintenance?{NVO_PORTAL_DEMO_DISABLED:'true'}:{})};
}
