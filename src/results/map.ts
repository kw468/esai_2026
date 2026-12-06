import { date, element, numeric, put, svg } from "./dom";
import type {
  AirportOutcome,
  MapGeometry,
  MapMetric,
  ReleasedRound,
} from "./types";

const labels: Record<MapMetric, string> = {
  cancellations: "Cancelled departures",
  departureDelay: "Average departure delay (min)",
  arrivalDelay: "Average arrival delay (min)",
};

export class AirportMap {
  private metric: MapMetric = "cancellations";
  private airport = "ATL";
  private round: ReleasedRound | undefined;
  private allRounds: ReleasedRound[] = [];
  private pins = new Map<string, SVGGElement>();

  constructor(private geometry: MapGeometry) {
    const requested = new URLSearchParams(location.search).get("airport");
    if (
      requested &&
      geometry.airports.some((airport) => airport.code === requested)
    )
      this.airport = requested;
    const chart = svg("svg", {
      viewBox: `0 0 ${geometry.width} ${geometry.height}`,
      role: "group",
      "aria-label": "Select an airport to inspect its outcomes",
    });
    for (const state of geometry.states)
      chart.append(
        svg("path", { d: state.path, class: "state", "aria-hidden": "true" }),
      );
    for (const airport of geometry.airports) {
      const pin = svg("g", {
        class: "airport-pin",
        tabindex: 0,
        role: "button",
        "data-airport": airport.code,
      });
      pin.append(
        svg("path", {
          d: `M${airport.x},${airport.y} L${airport.labelX + (airport.anchor === "end" ? -36 : -4)},${airport.labelY - 5}`,
          class: "callout",
        }),
      );
      pin.append(
        svg("circle", { cx: airport.x, cy: airport.y, r: 12, class: "halo" }),
      );
      pin.append(
        svg("circle", { cx: airport.x, cy: airport.y, r: 5, class: "marker" }),
      );
      const label = svg("text", {
        x: airport.labelX,
        y: airport.labelY,
        "text-anchor": airport.anchor,
      });
      label.textContent = airport.code;
      pin.append(label);
      pin.addEventListener("click", () => this.select(airport.code));
      pin.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        this.select(airport.code);
      });
      const title = svg("title");
      pin.append(title);
      this.pins.set(airport.code, pin);
      chart.append(pin);
    }
    element("airport-map").append(chart);
    const select = element<HTMLSelectElement>("airport-select");
    for (const airport of [...geometry.airports].sort((a, b) =>
      a.code.localeCompare(b.code),
    )) {
      const option = new Option(
        `${airport.code} · ${airport.name}`,
        airport.code,
      );
      select.add(option);
    }
    select.addEventListener("change", () => this.select(select.value));
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-metric]",
    )) {
      button.addEventListener("click", () => {
        this.metric = button.dataset.metric as MapMetric;
        this.render();
      });
    }
    this.render();
  }

  update(round: ReleasedRound | undefined, allRounds: ReleasedRound[]): void {
    this.round = round;
    this.allRounds = allRounds;
    this.render();
    this.renderTable();
  }

  private select(code: string): void {
    this.airport = code;
    this.render();
  }

  private max(): number {
    const codes = new Set(this.geometry.airports.map((a) => a.code));
    return Math.max(
      1,
      ...this.allRounds.flatMap((r) =>
        r.airports
          .filter((a) => codes.has(a.code))
          .map((a) => a[this.metric] ?? 0),
      ),
    );
  }

  private radius(value: number | null | undefined): number {
    return value == null
      ? 4
      : value === 0
        ? 4
        : 4 + 14 * Math.sqrt(value / this.max());
  }

  private render(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-metric]",
    ))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.metric === this.metric),
      );
    for (const airport of this.geometry.airports) {
      const pin = this.pins.get(airport.code);
      if (!pin) continue;
      const outcome = this.round?.airports.find((a) => a.code === airport.code);
      const value = outcome?.[this.metric];
      pin.classList.toggle("selected", airport.code === this.airport);
      pin.classList.toggle("no-data", value == null);
      pin.setAttribute("aria-pressed", String(airport.code === this.airport));
      const description = `${airport.code}, ${airport.name}: ${labels[this.metric]} ${numeric(value, 1)}${value == null ? ", no released observation" : ""}`;
      pin.setAttribute("aria-label", description);
      const title = pin.querySelector("title");
      if (title) title.textContent = description;
      pin
        .querySelector(".marker")
        ?.setAttribute("r", String(this.radius(value)));
      pin
        .querySelector(".halo")
        ?.setAttribute("r", String(this.radius(value) + 4));
    }
    put(
      "map-date",
      this.round ? date(this.round.forecastDate) : "Awaiting round results",
    );
    put("map-status", `${this.geometry.airports.length} selected airports`);
    this.renderDetail();
    this.renderLegend();
  }

  private renderDetail(): void {
    const location = this.geometry.airports.find(
      (a) => a.code === this.airport,
    );
    const outcome = this.round?.airports.find((a) => a.code === this.airport);
    element<HTMLSelectElement>("airport-select").value = this.airport;
    put("airport-heading", location?.name ?? this.airport);
    put(
      "airport-date",
      this.round
        ? date(this.round.forecastDate)
        : "Select a released round to see outcomes.",
    );
    put("airport-cancellations", numeric(outcome?.cancellations, 0));
    put(
      "airport-departure",
      outcome?.departureDelay == null
        ? "—"
        : `${numeric(outcome.departureDelay, 1)} min`,
    );
    put(
      "airport-arrival",
      outcome?.arrivalDelay == null
        ? "—"
        : `${numeric(outcome.arrivalDelay, 1)} min`,
    );
    put(
      "airport-coverage",
      outcome
        ? `Delay averages use ${numeric(outcome.departureObservations, 0)} departure and ${numeric(outcome.arrivalObservations, 0)} arrival observations.`
        : this.round
          ? "No airport outcomes supplied for this round."
          : "",
    );
  }

  private renderLegend(): void {
    put("legend-title", labels[this.metric]);
    const legend = document.getElementById("legend");
    if (!legend) return;
    legend.replaceChildren();
    if (!this.round?.airports.some((a) => a[this.metric] !== null)) {
      const note = svg("text", {
        x: 4,
        y: 27,
        fill: "#526379",
        "font-size": 13,
      });
      note.textContent = "No results released";
      legend.append(note);
      return;
    }
    for (const [index, value] of [0, this.max() / 2, this.max()].entries()) {
      const x = 18 + index * 78;
      legend.append(
        svg("circle", {
          cx: x,
          cy: 22,
          r: this.radius(value),
          fill: "#73a5ca",
          stroke: "white",
        }),
      );
      const label = svg("text", {
        x: x + 22,
        y: 27,
        fill: "#526379",
        "font-size": 13,
      });
      label.textContent = numeric(
        value,
        this.metric === "cancellations" ? 0 : 1,
      );
      legend.append(label);
    }
  }

  private renderTable(): void {
    const body = element<HTMLTableSectionElement>("airport-table-body");
    body.replaceChildren();
    for (const airport of [...this.geometry.airports].sort((a, b) =>
      a.code.localeCompare(b.code),
    )) {
      const outcome: AirportOutcome | undefined = this.round?.airports.find(
        (a) => a.code === airport.code,
      );
      const row = document.createElement("tr");
      for (const [index, content] of [
        `${airport.code} · ${airport.name}`,
        numeric(outcome?.cancellations, 0),
        numeric(outcome?.departureDelay, 1),
        numeric(outcome?.arrivalDelay, 1),
      ].entries()) {
        const cell = document.createElement("td");
        cell.textContent = content;
        if (index > 0) cell.className = "numeric";
        row.append(cell);
      }
      body.append(row);
    }
  }
}
