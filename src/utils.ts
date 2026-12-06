import type { BadgeProps, IconProps } from "./types";

export function singleLine(strings: TemplateStringsArray) {
    return strings[0].replace(/\s+/g, " ").trim();
}

export function hasIcon(iconProps: IconProps|undefined): iconProps is IconProps {
    return iconProps !== undefined;
}


export function roundedIconProps(icon: string): IconProps{
    return {
        icon,
        iconCustomClasses: "rounded-full mx-2",
    };
}

export function boxyIconProps(icon: string): IconProps{
    return {
        icon,
        iconCustomClasses: "mx-2",
    };
}

export function iconBadgeProps(label: string, iconProps: IconProps): BadgeProps{
    return {
        label,
        iconProps,
        customClasses: "bg-zinc-100 text-black",
    };
};

export function formatPieceDate(date: Date, month?: string): string {
    return (
        month ??
        date.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
        })
    );
}

export function extractYouTubeId(url?: string): string | undefined {
    if (!url) return undefined;
    const match = url.match(
        /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/))([\w-]{11})/,
    );
    return match?.[1];
}
