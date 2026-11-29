"use client";

import dynamic from "next/dynamic";

// "Today" is the device's date: render on the client only.
const DayView = dynamic(() => import("./home/DayView"), { ssr: false });

export default function HomePage() {
  return <DayView />;
}
