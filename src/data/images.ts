/** The website's replaceable pictures — see docs/assets.md. */
export const images = {
  hero: "/assets/hero/hero-main.jpg",
  about: "/assets/about/about-main.jpg",
  "project-1": "/assets/projects/project-01.jpg",
  "project-2": "/assets/projects/project-02.jpg",
  "project-3": "/assets/projects/project-03.jpg",
  "project-4": "/assets/projects/project-04.jpg",
};

export type ImageId = keyof typeof images;
