import SwiftUI
import WidgetKit

// UNVERIFIED: written without Xcode. Build it on a Mac before relying on it.

private let appGroup = "group.com.example.fuel"

struct Snapshot: Codable {
    var date: String
    var calories: Double
    var calorieGoal: Double
    var protein: Double
    var proteinGoal: Double
    var carbs: Double
    var carbsGoal: Double
    var fat: Double
    var fatGoal: Double

    static let placeholder = Snapshot(date: "", calories: 1250, calorieGoal: 2000, protein: 70, proteinGoal: 100, carbs: 150, carbsGoal: 250, fat: 40, fatGoal: 67)
    static let empty = Snapshot(date: "", calories: 0, calorieGoal: 2000, protein: 0, proteinGoal: 100, carbs: 0, carbsGoal: 250, fat: 0, fatGoal: 67)

    static func load() -> Snapshot {
        guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: "snapshot"),
              let data = json.data(using: .utf8),
              let snap = try? JSONDecoder().decode(Snapshot.self, from: data) else { return .empty }
        // A snapshot from an earlier day is not today's intake.
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        if snap.date != f.string(from: Date()) {
            var fresh = Snapshot.empty
            fresh.calorieGoal = snap.calorieGoal; fresh.proteinGoal = snap.proteinGoal
            fresh.carbsGoal = snap.carbsGoal; fresh.fatGoal = snap.fatGoal
            return fresh
        }
        return snap
    }
}

struct Entry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snapshot: .placeholder) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: Date(), snapshot: context.isPreview ? .placeholder : .load())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        // Refresh at the next midnight so a new day starts at zero even if the app is not opened.
        let midnight = Calendar.current.nextDate(after: Date(), matching: DateComponents(hour: 0, minute: 1), matchingPolicy: .nextTime) ?? Date().addingTimeInterval(3600)
        completion(Timeline(entries: [Entry(date: Date(), snapshot: .load())], policy: .after(midnight)))
    }
}

struct MacroBar: View {
    let label: String, value: Double, goal: Double
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(label) \(Int(value.rounded()))/\(Int(goal.rounded())) g").font(.caption2)
            ProgressView(value: min(value, goal), total: max(goal, 1))
        }
    }
}

struct FuelWidgetView: View {
    var entry: Entry
    @Environment(\.widgetFamily) var family
    var body: some View {
        let s = entry.snapshot
        let left = Int((s.calorieGoal - s.calories).rounded())
        VStack(alignment: .leading, spacing: 6) {
            Text("\(Int(s.calories.rounded())) / \(Int(s.calorieGoal.rounded())) kcal").font(.headline)
            Text(left >= 0 ? "\(left) kcal left" : "\(-left) kcal over").font(.caption).foregroundStyle(.secondary)
            if family != .systemSmall {
                MacroBar(label: "Protein", value: s.protein, goal: s.proteinGoal)
                MacroBar(label: "Carbs", value: s.carbs, goal: s.carbsGoal)
                MacroBar(label: "Fat", value: s.fat, goal: s.fatGoal)
            }
        }
        .containerBackground(.fill.tertiary, for: .widget)
    }
}

struct FuelWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FuelWidget", provider: Provider()) { FuelWidgetView(entry: $0) }
            .configurationDisplayName("Today")
            .description("Calories and macros against your goals.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct FuelWidgetBundle: WidgetBundle {
    var body: some Widget { FuelWidget() }
}
