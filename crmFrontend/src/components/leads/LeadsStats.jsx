
const stats = [
  {
    title: "Total Leads",
    value: "0",
    description: "All enquiries",
  },
  {
    title: "New Enquiries",
    value: "0",
    description: "Recently received",
  },
  {
    title: "Interested",
    value: "0",
    description: "Potential customers",
  },
  {
    title: "Confirmed",
    value: "0",
    description: "Converted leads",
  },
];

function LeadsStats() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {stats.map((stat) => (
        <div
          key={stat.title}
          className="bg-white border border-[#E4E0D8] rounded-xl p-5"
        >
          <p className="text-sm font-medium text-[#858078]">
            {stat.title}
          </p>

          <h2 className="text-2xl font-semibold text-[#252525] mt-3">
            {stat.value}
          </h2>

          <p className="text-xs text-[#858078] mt-2">
            {stat.description}
          </p>
        </div>
      ))}
    </div>
  );
}

export default LeadsStats;
