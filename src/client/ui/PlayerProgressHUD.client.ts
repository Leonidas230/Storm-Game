const Players = game.GetService("Players");
const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const existingGui = playerGui.FindFirstChild("PlayerProgressHUD");
existingGui?.Destroy();

const screenGui = new Instance("ScreenGui");
screenGui.Name = "PlayerProgressHUD";
screenGui.IgnoreGuiInset = true;
screenGui.ResetOnSpawn = false;
screenGui.DisplayOrder = 100;
screenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
screenGui.Parent = playerGui;

function createNumberLabel(
  name: string,
  position: UDim2,
  size: UDim2,
): TextLabel {
  const label = new Instance("TextLabel");
  label.Name = name;
  label.AnchorPoint = new Vector2(0, 0.5);
  label.Position = position;
  label.Size = size;
  label.BackgroundTransparency = 1;
  label.Font = Enum.Font.GothamBold;
  label.Text = "0";
  label.TextColor3 = Color3.fromRGB(255, 255, 255);
  label.TextScaled = true;
  label.TextStrokeColor3 = Color3.fromRGB(0, 0, 0);
  label.TextStrokeTransparency = 0.15;
  label.TextXAlignment = Enum.TextXAlignment.Left;
  label.ZIndex = 100;
  label.Parent = screenGui;
  return label;
}

const levelLabel = createNumberLabel(
  "Level",
  UDim2.fromScale(0.84, 0.085),
  UDim2.fromScale(0.08, 0.065),
);
const killsLabel = createNumberLabel(
  "ImpKills",
  UDim2.fromScale(0.04, 0.52),
  UDim2.fromScale(0.07, 0.06),
);
const hornsLabel = createNumberLabel(
  "Horns",
  UDim2.fromScale(0.04, 0.65),
  UDim2.fromScale(0.07, 0.06),
);

task.spawn(() => {
  const leaderstats = player.WaitForChild("leaderstats");
  const level = leaderstats.WaitForChild("Level");
  const kills = leaderstats.WaitForChild("Kills");
  const horns = leaderstats.WaitForChild("Horns");

  if (
    !level.IsA("IntValue") ||
    !kills.IsA("IntValue") ||
    !horns.IsA("IntValue")
  ) {
    warn(
      `Cannot display progression for ${player.Name}: expected Level, Kills, and Horns IntValues.`,
    );
    return;
  }

  const updateLabels = () => {
    levelLabel.Text = tostring(level.Value);
    killsLabel.Text = tostring(kills.Value);
    hornsLabel.Text = tostring(horns.Value);
  };

  level.Changed.Connect(updateLabels);
  kills.Changed.Connect(updateLabels);
  horns.Changed.Connect(updateLabels);
  updateLabels();
});
