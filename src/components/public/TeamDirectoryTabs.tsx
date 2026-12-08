"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ORGANIZATION_IDENTITY,
  TEAM_DIMENSIONS,
} from "@/data/organization";
import type { TeamDimension, TeamMember } from "@/types/database";

interface TeamDirectoryTabsProps {
  members: TeamMember[];
}

type DimensionFilter = "all" | TeamDimension;

function countPeople(list: TeamMember[]): number {
  return list.reduce(
    (sum, item) =>
      sum +
      (item.entry_type === "group" && item.group_members.length > 0
        ? item.group_members.length
        : 1),
    0
  );
}

function IndividualPortraitCard({ member }: { member: TeamMember }) {
  return (
    <article className="group space-y-2.5">
      <div className="relative w-full aspect-[3/4] bg-elevated overflow-hidden border border-border-subtle">
        <Image
          src={member.photo_url || ORGANIZATION_IDENTITY.portraitPlaceholderPath}
          alt={`${member.name}, ${member.role_title}`}
          fill
          sizes="(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 22vw"
          style={{
            objectPosition: `${member.photo_focus_x ?? 50}% ${member.photo_focus_y ?? 22}%`,
          }}
          className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
        />
      </div>
      <div className="space-y-0.5">
        <h4 className="font-display font-medium text-base sm:text-lg lg:text-xl leading-[1.2] text-text-primary">
          {member.name}
        </h4>
        <p className="text-xs text-text-secondary leading-[1.4]">
          {member.role_title}
        </p>
      </div>
    </article>
  );
}

function GroupPhotoCard({ group }: { group: TeamMember }) {
  return (
    <article className="group space-y-3.5">
      <div className="relative w-full aspect-[16/10] bg-elevated overflow-hidden border border-border-subtle">
        <Image
          src={group.photo_url || ORGANIZATION_IDENTITY.heroImagePath}
          alt={`${group.name}, ${group.role_title}`}
          fill
          sizes="(max-width: 1024px) 94vw, 54vw"
          style={{
            objectPosition: `${group.photo_focus_x ?? 50}% ${group.photo_focus_y ?? 35}%`,
          }}
          className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
        />
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="font-display font-medium text-xl sm:text-2xl leading-[1.18] text-text-primary">
            {group.name}
          </h4>
          <p className="text-xs uppercase tracking-[0.12em] text-accent-gold">
            {group.role_title}
          </p>
        </div>

        {group.group_members.length > 0 ? (
          <ul className="pt-2.5 border-t border-border-subtle grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs sm:text-sm text-text-secondary">
            {group.group_members.map((personName, idx) => (
              <li key={`${personName}-${idx}`} className="truncate">
                {personName}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

export function TeamDirectoryTabs({ members }: TeamDirectoryTabsProps) {
  const [selectedDimension, setSelectedDimension] =
    useState<DimensionFilter>("all");

  if (members.length === 0) {
    return (
      <div className="border-t border-border-subtle pt-6 max-w-lg">
        <p className="text-sm leading-[1.65] text-text-secondary">
          Data kepengurusan periode aktif belum tersedia di database.
        </p>
      </div>
    );
  }

  const populatedDimensions = TEAM_DIMENSIONS.map((dimension) => {
    const dimMembers = members.filter(
      (member) => member.dimension === dimension.key
    );
    return {
      ...dimension,
      members: dimMembers,
      peopleCount: countPeople(dimMembers),
    };
  }).filter((item) => item.members.length > 0);

  const totalPeople = countPeople(members);

  const visibleGroups =
    selectedDimension === "all"
      ? populatedDimensions
      : populatedDimensions.filter((dim) => dim.key === selectedDimension);

  return (
    <div className="space-y-8 lg:space-y-12">
      <div
        role="tablist"
        aria-label="Filter dimensi kepengurusan"
        className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar border-b border-border-subtle -mx-5 px-5 sm:mx-0 sm:px-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedDimension === "all"}
          onClick={() => setSelectedDimension("all")}
          className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-sm font-medium border-b-2 transition-colors duration-200 -mb-[1px] ${
            selectedDimension === "all"
              ? "border-accent-red text-text-primary"
              : "border-transparent text-text-secondary hover:text-text-primary"
          }`}
        >
          <span>Semua</span>
          <span className="numeric-tabular ml-1.5 text-xs text-text-muted">
            ({totalPeople})
          </span>
        </button>

        {populatedDimensions.map((dim) => {
          const isActive = selectedDimension === dim.key;
          return (
            <button
              key={dim.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedDimension(dim.key)}
              className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-sm font-medium border-b-2 transition-colors duration-200 -mb-[1px] ${
                isActive
                  ? "border-accent-red text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>{dim.shortLabel}</span>
              <span className="numeric-tabular ml-1.5 text-xs text-text-muted">
                ({dim.peopleCount})
              </span>
            </button>
          );
        })}
      </div>

      {/* Daftar Anggota & Foto Kelompok per Dimensi */}
      <div className="space-y-14 lg:space-y-16">
        {visibleGroups.map((dimension) => {
          const individuals = dimension.members.filter(
            (m) => m.entry_type !== "group"
          );
          const groups = dimension.members.filter(
            (m) => m.entry_type === "group"
          );
          const isLeaderWithGroups =
            individuals.length === 1 && groups.length >= 1;

          return (
            <div key={dimension.key} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-border-subtle/70 pb-4">
                <h3 className="font-display font-medium text-2xl lg:text-[30px] leading-[1.15] text-text-primary">
                  {dimension.label}
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary max-w-md">
                  {dimension.description}
                </p>
              </div>

              {isLeaderWithGroups ? (
                /* Pola Khusus: 1 Ketua Dimensi (Potret 3:4) berdampingan dengan Foto Bersama Anggota (16:10) */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-4 max-w-xs lg:max-w-none">
                    <IndividualPortraitCard member={individuals[0]} />
                  </div>
                  <div className="lg:col-span-8 space-y-8">
                    {groups.map((group) => (
                      <GroupPhotoCard key={group.id} group={group} />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-10">
                  {individuals.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-5 lg:gap-x-6 lg:gap-y-10">
                      {individuals.map((member) => (
                        <IndividualPortraitCard key={member.id} member={member} />
                      ))}
                    </div>
                  ) : null}

                  {groups.length > 0 ? (
                    <div
                      className={`grid grid-cols-1 gap-8 ${
                        groups.length > 1 ? "md:grid-cols-2" : "max-w-3xl"
                      }`}
                    >
                      {groups.map((group) => (
                        <GroupPhotoCard key={group.id} group={group} />
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
