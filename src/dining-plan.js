// North entrance faces +X in the campus coordinate system. The marked image
// runs from +X to -X vertically, and +Z to the right.
export const N=20.34,E=-326.51,S=60.02,W=-402.07,glazing=43.32,annex=-355;
export const mainEnd=-375, shopEnd=-381, link=27.65, escalator=-339.5;
export const beltZ=47,landingEnd=48.5;
export const mainPlan=[[mainEnd,N],[E,N],[E,glazing],
  [escalator+6,glazing],[escalator+6,landingEnd],[escalator-6,landingEnd],[escalator-6,glazing],[-356,glazing],[-356,47.6],[-363,47.6],[-363,glazing],[mainEnd,glazing]];
export const shops=[[-363,glazing],[-363,47.6],[-356,47.6],[-356,glazing],[annex,glazing],[annex,S],[W,S],[W,37.5],[-391.5,23.2],[shopEnd,23.2],[shopEnd,glazing]];
export const passage=[[shopEnd,link-2],[mainEnd,link-2],[mainEnd,link+2],[shopEnd,link+2]];
export const outline=[...mainPlan.slice(0,7),...shops.slice(4,-1),...passage.slice(0,2)];
// Both runs start from the east. Only the plaza stair is outdoor-only.
export const stairs=[{x:-328.55,z:22.46},{x:-358,z:45.45,outdoor:true}];
export const stairEntry=[21.8,24.15];
