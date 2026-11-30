import type { AboutProps } from "../types";
import { singleLine } from "../utils";

const introduction = singleLine`
    I was born in Monterey, California, and grew up in Pensacola, Florida, Misawa, Japan, and Pennsylvania
    before my family settled in Howard County, Maryland. I spent about twenty years there before moving
    to Germany for work. I came back to Maryland in 2026, I’ve come to think of Howard County as home — or at 
    least a familiar waypoint.
`;

const currentWork = singleLine`
    Since returning to Maryland, I've started aThousandCarets, a software company.
    You can see what we're building on the aThousandCarets website.
`;

const fastTrack = singleLine`
    I recently graduated from the MIC's HoCo Fast Track program. It was well run, and access to the
    mentors alone made it a steal for me. When you're getting a company off the ground on a tight
    budget, being able to talk through your decisions with people who've done it before goes a long way.
    I'm still putting what I learned to work, and I'd happily recommend the program to anyone
    starting a business in Howard County.
`;

const academics = singleLine`
    I studied computer science (B.Sc.) and German (B.A.) at the University of Maryland, College Park.
    I spent a semester abroad at Munich University of Applied Sciences, where I took five computer science
    courses, three of them taught entirely in German. Through Maryland's First-Year Innovation & Research
    Experience program, I also built a simulation environment for testing how autonomous systems use
    simultaneous localization and mapping (SLAM) to navigate unfamiliar terrain.
`;

const professionalCareer = singleLine`
    I started a landscaping business and ran it for more than a decade, including while I was in college.
    During that time, I worked on large-scale data analysis at the Johns Hopkins Applied Physics Laboratory
    and built internal dashboards for a construction firm. After graduation, I moved to Germany to develop
    automotive software. I helped take a product from prototype through deployment and certification for
    a new California emissions regulation. It was the first software certified under that regulation.
`;

const miscellaneous = singleLine`
    I also drove and dispatched buses for Shuttle-UM while I was in college. I earned my commercial
    driver's license and helped maintain the same buses I drove. I've also worked in sound and lighting
    for school, community, and professional productions, and spent five seasons refereeing youth soccer.
`;

export const aboutConfig: AboutProps = {
    paragraphs: [
        introduction,
        currentWork,
        fastTrack,
        academics,
        professionalCareer,
        miscellaneous,
    ],
};