export interface ProjectSummary {
  id: string;
  name: string;
  subtitle: string;
  createdAt: string;
  updatedAt: string;
  spriteCount?: number;
  roomCount?: number;
  dungeonCount?: number;
}

export interface ProjectsRegistryResponse {
  activeProjectId: string;
  projects: ProjectSummary[];
}
