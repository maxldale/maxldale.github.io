
export interface IconProps {
    icon: string,
    iconCustomClasses: string,
};

export interface BadgeProps {
    label: string,
    iconProps: IconProps | undefined,
    customClasses: string,
};


export interface ProjectInfo {
    id: number,
    title: string,
    synopsis: string,
    badgeProps: Array<BadgeProps>,
    description: string,
    actionText: string|undefined,
    actionUrl: string|undefined,
}


//export type ProjectTileProps = Omit<ProjectInfo, 'description' | 'actionText' | 'actionUrl' >;

//export type RawProjectInfo = Omit<ProjectInfo, 'id'>;

export interface ProjectProps {
    projects: Array<ProjectInfo>,
}

export interface HeroProps {
    imageSource: string,
    imageAltText: string,
    primaryIntroduction: string,
    secondaryIntroduction: string,
    hook: string,
}

export interface AboutProps {
    paragraphs: Array<String>,
}

export type PieceFormat = 'essay' | 'side-by-side' | 'video';

export interface StanzaPair {
    original: string[];
    variant: string[];
}

export interface LyricWord {
    time?: number;
    endTime?: number;
    text: string;
    type?: 'word' | 'punctuation' | 'non-verbal';
    spaceBefore?: boolean;
}

export interface LyricLine {
    section?: string;
    speaker?: string;
    overlap?: boolean;
    time: number;
    endTime?: number;
    text?: string;
    words?: LyricWord[];
}

//export type ProjectModalProps = Omit<ProjectInfo, 'synopsis' | 'badgeProps'>;